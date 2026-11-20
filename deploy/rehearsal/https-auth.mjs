import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';

const sessionPath = '/api/admin/session';
const dashboardPath = '/api/admin/dashboard';
const cookieName = '__Host-portfolio-admin';
const eightHours = 8 * 60 * 60 * 1000;

export async function rehearseAuthentication({ https, site, api, query, provision, secrets, safe, audit, gateway, verify, lifecycle, rateProbe, concurrentRateProbe, cacheControls }) {
  // Use the existing lockfile's cookie implementation rather than injecting a
  // Cookie header across origins or depending on a new package installation.
  const { Cookie, CookieJar } = createRequire(new URL('../../frontend/package.json', import.meta.url))('tough-cookie');
  const jar = new CookieJar(undefined, { prefixSecurity: 'strict' });
  const email = 'phase6c05a-' + randomBytes(16).toString('hex') + '@example.invalid';
  const password = 'Aa9!' + randomBytes(32).toString('hex');
  const incorrect = password + 'x';
  secrets.push(email, incorrect, password);
  let count = 0;
  let tokenHash;
  let userId;
  let sessionToken;
  const loginWindow = { earliest: 0, latest: 0 };
  const check = async (message, action) => {
    await action();
    count++;
    console.log('PASS auth ' + message);
  };
  const mutationHeaders = { origin: site, 'x-admin-request': '1', 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' };
  const login = (role, suppliedPassword) => https(role, sessionPath, {
    method: 'POST', headers: mutationHeaders, body: JSON.stringify({ email, password: suppliedPassword }),
  });
  async function stored(role, path, options = {}, context = 'strict') {
    const origin = role === 'frontend' ? site : api;
    const cookie = await jar.getCookieString(origin + path, { sameSiteContext: context });
    return https(role, path, { ...options, headers: { ...options.headers, ...(cookie && { cookie }) } });
  }
  function status(response, expected) {
    assert.equal(response.status, expected, 'Unexpected HTTPS status');
    assert.equal(response.authorized, true, 'HTTPS connection was not verified');
  }
  const findUser = () => query(`SELECT "Id" FROM "AspNetUsers" WHERE "Email" = '${email}';`);
  const sessions = id => query(`SELECT count(*) FROM "AdminSessions" WHERE "UserId" = '${id}';`);
  assert.equal(query('SELECT count(*) FROM "AspNetUsers";'), '0');
  assert.equal(query('SELECT count(*) FROM "AdminSessions";'), '0');
  try {
    provision(email, password);
    userId = findUser();
    assert.ok(/^[a-f0-9-]{36}$/i.test(userId), 'Expected a single disposable administrator ID');
    secrets.push(userId);
    await check('anonymous BFF/API reads denied and API login requires gateway', async () => {
      for (const role of ['frontend', 'api']) status(await https(role, dashboardPath), 401);
      const direct = await login('api', password);
      status(direct, 403);
      safe(direct.text + JSON.stringify(direct.headers));
      assert.equal(sessions(userId), '0');
    });
    await check('incorrect credentials rejected without cookie or persisted session', async () => {
      loginWindow.earliest = Date.now();
      const result = await login('frontend', incorrect);
      loginWindow.latest = Date.now();
      status(result, 401);
      assert.equal(JSON.parse(result.text).error, 'credentials');
      assert.ok(!result.headers['set-cookie'], 'Failed login issued a cookie');
      safe(result.text + JSON.stringify(result.headers));
      assert.equal(sessions(userId), '0');
    });
    let browserExpiry;
    await check('correct credentials issue one secure host-only cookie and a token-free response', async () => {
      const timestamp = Date.now();
      const result = await login('frontend', password);
      assert.equal(result.headers['set-cookie']?.length, 1);
      const cookie = Cookie.parse(result.headers['set-cookie'][0]);
      assert.ok(cookie && /^[a-f0-9]{64}$/i.test(cookie.value), 'Expected an opaque session cookie');
      secrets.push(cookie.value);
      sessionToken = cookie.value;
      tokenHash = createHash('sha256').update(cookie.value).digest('hex').toUpperCase();
      const storedCookie = await jar.setCookie(result.headers['set-cookie'][0], site + sessionPath, { sameSiteContext: 'strict' });
      status(result, 200);
      assert.ok(cookie.key === cookieName && cookie.secure && cookie.httpOnly && cookie.sameSite === 'strict' &&
        cookie.path === '/' && cookie.domain === null && storedCookie.hostOnly, 'Cookie attributes differ from the expected policy');
      browserExpiry = cookie.expiryTime();
      assert.ok(Math.abs(browserExpiry - timestamp - eightHours) < 15000, 'Unexpected cookie expiration');
      assert.match(result.headers['cache-control'], /no-store/);
      safe(result.text);
      assert.ok(JSON.parse(result.text).signedIn === true, 'Expected login confirmation');
    });
    await check('PostgreSQL stores one hashed session for the provisioned administrator', () => {
      const row = query(`SELECT json_build_object('expiresMs', extract(epoch FROM s."ExpiresAt") * 1000,
        'lifetime', extract(epoch FROM (s."ExpiresAt" - s."CreatedAt")), 'stampMatches', s."SecurityStamp" = u."SecurityStamp")
        FROM "AdminSessions" s JOIN "AspNetUsers" u ON u."Id" = s."UserId"
        WHERE s."UserId" = '${userId}' AND s."TokenHash" = '${tokenHash}';`);
      assert.ok(row, 'No matching hashed session row');
      const record = JSON.parse(row);
      assert.equal(Number(record.lifetime), eightHours / 1000);
      assert.ok(record.stampMatches && Math.abs(Number(record.expiresMs) - browserExpiry) < 1000);
      assert.equal(sessions(userId), '1');
    });
    await check('cookie jar scopes sessions to the HTTPS site and excludes script reads', async () => {
      assert.ok((await jar.getCookieString(site + dashboardPath, { sameSiteContext: 'strict' })).startsWith(cookieName + '='));
      for (const [url, options] of [
        [api + dashboardPath, { sameSiteContext: 'strict' }],
        [site.replace('https:', 'http:') + dashboardPath, { sameSiteContext: 'strict' }],
        [site + dashboardPath, { sameSiteContext: 'lax' }],
        [site + dashboardPath, { sameSiteContext: 'strict', http: false }],
      ]) assert.ok(!(await jar.getCookieString(url, options)), 'Cookie selected for an unintended request');
      status(await stored('api', dashboardPath), 401);
    });
    await check('authenticated BFF dashboard and current session reads succeed', async () => {
      for (const path of [dashboardPath, sessionPath]) {
        const response = await stored('frontend', path);
        status(response, 200);
        safe(response.text + JSON.stringify(response.headers));
        assert.match(response.headers['cache-control'], /no-store/);
        const payload = JSON.parse(response.text);
        assert.ok(payload && typeof payload === 'object');
        if (path === sessionPath) assert.ok(payload.role === 'Administrator' && Math.abs(Date.parse(payload.expiresAt) - browserExpiry) < 1000);
      }
    });
    await check('authenticated mutation requires CSRF headers and accepts the same-origin contract', async () => {
      const refresh = options => stored('frontend', '/api/admin/refresh', { method: 'POST', body: '{}', ...options });
      status(await refresh({ headers: { 'content-type': 'application/json' } }), 403);
      status(await refresh({ headers: { ...mutationHeaders, origin: 'https://other.example.invalid' } }), 403);
      const accepted = await refresh({ headers: mutationHeaders });
      status(accepted, 200);
      assert.ok(JSON.parse(accepted.text).refreshed === true);
    });
    if (audit) await audit({ https, site, query, secrets, safe, gateway, verify,
      userId, email, password, token: sessionToken, tokenHash, mutationHeaders, lifecycle, rateProbe, concurrentRateProbe, loginWindow, cacheControls });
    await check('persisted expiry is enforced while the client still holds a valid cookie', async () => {
      const filter = `WHERE "UserId" = '${userId}' AND "TokenHash" = '${tokenHash}'`;
      try {
        const changed = query(`WITH expired AS (UPDATE "AdminSessions" SET "ExpiresAt" = now() - interval '1 minute' ${filter} RETURNING 1) SELECT count(*) FROM expired;`);
        assert.equal(changed, '1');
        assert.ok(await jar.getCookieString(site + dashboardPath, { sameSiteContext: 'strict' }));
        status(await stored('frontend', dashboardPath), 401);
      } finally {
        // Restore the original expiry so cleanup can revoke through the application.
        query(`UPDATE "AdminSessions" SET "ExpiresAt" = "CreatedAt" + interval '8 hours' ${filter};`);
      }
    });
  } finally {
    const actualId = findUser();
    if (actualId) {
      assert.ok(/^[a-f0-9-]{36}$/i.test(actualId) && (!userId || userId === actualId), 'Disposable administrator identity changed');
      if (sessions(actualId) !== '0') {
        const body = '{}';
        const result = await stored('frontend', sessionPath, {
          method: 'DELETE', headers: { ...mutationHeaders, 'content-length': String(Buffer.byteLength(body)) }, body,
        });
        status(result, 200);
        assert.ok(JSON.parse(result.text).revoked === true && sessions(actualId) === '0', 'Application did not revoke the disposable session');
        assert.equal(result.headers['set-cookie']?.length, 1);
        const revoked = await jar.setCookie(result.headers['set-cookie'][0], site + sessionPath, { sameSiteContext: 'strict' });
        assert.ok(revoked.key === cookieName && revoked.maxAge === 0 && revoked.secure && revoked.httpOnly, 'Logout must expire the secure cookie');
        assert.ok(!(await jar.getCookieString(site + sessionPath, { sameSiteContext: 'strict' })), 'Logout did not clear the cookie jar');
        console.log('PASS cleanup application logout removed persisted session and expired the cookie');
      }
      const removed = query(`WITH removed AS (DELETE FROM "AspNetUsers" u WHERE u."Id" = '${actualId}'
        AND u."Email" = '${email}' AND NOT EXISTS (SELECT FROM "AdminSessions" s WHERE s."UserId" = u."Id")
        RETURNING 1) SELECT count(*) FROM removed;`);
      assert.equal(removed, '1');
      assert.equal(findUser(), '');
      assert.equal(query('SELECT count(*) FROM "AdminSessions";'), '0');
      console.log('PASS cleanup removed the verified disposable administrator');
    }
  }
  console.log(count + '/' + count + ' real HTTPS authentication checks passed');
}
