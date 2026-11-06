// Real local HTTP regression. Uses an explicitly provisioned disposable administrator.
// No successful content writes; credentials, cookies and private response bodies are never logged.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const frontend = process.env.TEST_FRONTEND_URL ?? 'http://localhost:3001';
const api = process.env.TEST_API_URL ?? 'http://localhost:5080';
const origin = process.env.TEST_ADMIN_ORIGIN ?? frontend;
for (const address of [frontend, api]) assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(address).hostname), 'Local targets only');
const fixture = JSON.parse((await readFile(new URL('../.local/phase4-test-admin.json', import.meta.url), 'utf8')).replace(/^\uFEFF/, ''));
assert.ok(/^phase4-[a-f0-9]{32}@example\.invalid$/.test(fixture.email), 'Only the identified disposable account is allowed');
let count = 0;
function check(condition, name) { assert.ok(condition, name); count++; }
const id = '00000000-0000-0000-0000-000000000001';
const routes = [['GET','dashboard'],['GET','profile'],['PUT','profile'],['GET','settings'],['PUT','settings'],['GET','contact-messages'],['GET',`contact-messages/${id}`],['PATCH',`contact-messages/${id}`],['DELETE',`contact-messages/${id}`],['GET','session']];
for (const resource of ['projects','project-categories','experiences','education','skills','skill-categories','social-links'])
  routes.push(['GET',resource],['GET',`${resource}/${id}`],['POST',resource],['PUT',`${resource}/${id}`],['DELETE',`${resource}/${id}`]);
async function call(base, path, method = 'GET', body, cookie = '', overrides = {}) {
  return fetch(base + path, { method, redirect: 'manual', signal: AbortSignal.timeout(30000),
    headers: { Origin: origin, 'Content-Type': 'application/json', 'X-Admin-Request': '1', ...(cookie ? { Cookie: cookie } : {}), ...overrides },
    ...(method === 'GET' ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body ?? {}) }) });
}
let cookie = '';
try {
  if (!process.env.TEST_COOKIE_ONLY) {
    for (const base of [frontend, api]) for (const [method, path] of routes) {
      const response = await call(base, '/api/admin/' + path, method);
      check(response.status === 401, `Anonymous ${base === api ? 'API' : 'BFF'} ${method} ${path}`);
      check(response.headers.get('cache-control')?.includes('no-store'), 'Private responses cannot be cached');
    }
    check((await call(frontend, '/api/admin/refresh', 'POST')).status === 401, 'Anonymous cache invalidation denied');
    for (const lang of ['en','tr']) for (const path of [`/${lang}/admin/login`,`/${lang}/admin`,`/${lang}/admin/projects`,`/${lang}/admin/contact-messages`]) {
      const r = await call(frontend, path);
      check(r.headers.get('content-security-policy') === "frame-ancestors 'none'" && r.headers.get('x-frame-options') === 'DENY', `Frame protection: ${path}`);
      check(r.headers.get('x-content-type-options') === 'nosniff', 'MIME protection');
      if (!path.endsWith('/login')) check([307,308].includes(r.status) && new URL(r.headers.get('location'), frontend).pathname === `/${lang}/admin/login`, 'Protected page redirects only to local login');
    }
    for (const base of [frontend, api]) {
      const r = await call(base, base === frontend ? '/en' : '/api/profile');
      check(r.status === 200 && r.headers.get('x-content-type-options') === 'nosniff', 'Public content MIME header');
    }
    for (const maliciousOrigin of ['https://evil.invalid','null',origin + '.evil.invalid'])
      check((await call(frontend, '/api/admin/session', 'POST', fixture, '', { Origin: maliciousOrigin })).status === 403, 'Cross-origin login rejected');
    check((await call(api, '/api/admin/session', 'POST', fixture, '', { 'X-Forwarded-For':'127.0.0.1', 'X-Forwarded-Proto':'https' })).status === 403, 'Direct login needs gateway; forwarded headers cannot bypass it');
    const malformed = await call(frontend, '/api/admin/session', 'POST', '{bad-json');
    check(malformed.status === 400, 'Malformed JSON rejected');
    check(!/stack|exception|connectionstring|password/i.test(await malformed.text()), 'No sensitive parser diagnostics');
    check((await call(frontend, '/api/admin/projects', 'POST', { text:'x'.repeat(262145) })).status === 413, 'BFF body cap');
    check((await call(api, '/api/contact', 'POST', { message:'x'.repeat(33000) })).status === 413, 'Kestrel contact body cap');
    const cors = await fetch(api + '/api/contact', { method:'OPTIONS', headers: {Origin:'https://evil.invalid','Access-Control-Request-Method':'POST'} });
    check(!cors.headers.has('access-control-allow-origin') && !cors.headers.has('access-control-allow-credentials'), 'Foreign CORS preflight not authorized');
    const allowed = await fetch(api + '/api/contact', { method:'OPTIONS', headers: {Origin:'http://localhost:3000','Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type'} });
    check(allowed.headers.get('access-control-allow-origin') === 'http://localhost:3000' && !allowed.headers.has('access-control-allow-credentials'), 'Explicit local public CORS without credentials');
  }
  const login = await call(frontend, '/api/admin/session', 'POST', fixture, 'portfolio-admin-dev=' + 'F'.repeat(64));
  check(login.status === 200, 'Real fixture login');
  const header = login.headers.get('set-cookie') ?? '';
  cookie = header.split(';')[0];
  check(/httponly/i.test(header) && /samesite=strict/i.test(header) && /path=\//i.test(header) && !/domain=/i.test(header), 'HttpOnly Strict host-only cookie');
  if (new URL(origin).protocol === 'https:') check(cookie.startsWith('__Host-portfolio-admin=') && /; secure/i.test(header), 'HTTPS configuration emits __Host Secure cookie');
  check(cookie.split('=')[1] !== 'F'.repeat(64), 'Login rotates attacker-provided session');
  check(JSON.stringify(await login.json()) === '{"signedIn":true}', 'No token or identity in login JSON');
  check((await call(frontend, '/api/admin/dashboard', 'GET', undefined, cookie)).status === 200, 'Authenticated dashboard');
  if (!process.env.TEST_COOKIE_ONLY) {
    for (const method of ['POST','PUT','PATCH','DELETE']) for (const overrides of [{Origin:'https://evil.invalid'},{Origin:'null'},{'X-Admin-Request':''},{'Content-Type':'text/plain'},{'Sec-Fetch-Site':'cross-site'}])
      check((await call(frontend, '/api/admin/projects', method, {}, cookie, overrides)).status === 403, `CSRF ${method} rejected`);
    check((await call(frontend, '/api/admin/refresh', 'POST', {}, cookie, {Origin:'https://evil.invalid'})).status === 403, 'Authenticated foreign cache invalidation denied');
    check((await call(frontend, '/api/admin/contact-messages', 'GET', undefined, cookie)).status === 200, 'Inbox authorized, contents not logged');
    const replacement = await call(frontend, '/api/admin/session', 'POST', fixture, cookie);
    check(replacement.status === 200, 'Session replacement login');
    const old = cookie; cookie = (replacement.headers.get('set-cookie') ?? '').split(';')[0];
    check(cookie !== old && (await call(frontend, '/api/admin/session', 'GET', undefined, old)).status === 401, 'Replaced session cannot replay');
  }
  const logout = await call(frontend, '/api/admin/session', 'DELETE', {}, cookie);
  check(logout.status === 200 && /max-age=0/i.test(logout.headers.get('set-cookie') ?? ''), 'Logout deletes browser cookie');
  check((await call(frontend, '/api/admin/dashboard', 'GET', undefined, cookie)).status === 401, 'Logged-out cookie cannot replay');
  cookie = '';
  console.log(`${count}/${count} real HTTP security checks passed (${process.env.TEST_COOKIE_ONLY ? 'HTTPS-cookie configuration only; transport remains local HTTP' : 'BFF + Kestrel API'}). No secrets or private response bodies logged.`);
} finally {
  if (cookie) await call(frontend, '/api/admin/session', 'DELETE', {}, cookie).catch(() => {});
}
