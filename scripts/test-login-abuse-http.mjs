// Run LAST against local Docker. Locks only the explicitly disposable fixture account.
// It intentionally fills the shared login window; allow 60 seconds before other logins.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const origin = 'http://localhost:3000';
const fixture = JSON.parse((await readFile(new URL('../.local/phase4-test-admin.json', import.meta.url), 'utf8')).replace(/^\uFEFF/, ''));
assert.ok(/^phase4-[a-f0-9]{32}@example\.invalid$/.test(fixture.email), 'Only the identified disposable account is allowed');
async function login(email, password) {
  return fetch(origin + '/api/admin/session', {method:'POST', redirect:'manual', signal:AbortSignal.timeout(30000), headers:{Origin:origin,'Content-Type':'application/json','X-Admin-Request':'1'}, body:JSON.stringify({email,password})});
}
const wrong = 'DeliberatelyWrongFixturePassword!';
let generic;
for (let attempt = 0; attempt < 5; attempt++) {
  const response = await login(fixture.email, wrong);
  assert.equal(response.status, 401, 'Start with a fresh login rate window and unlocked fixture');
  const body = await response.text();
  generic ??= body;
  assert.ok(body === generic, 'Failure responses remain generic');
}
const locked = await login(fixture.email, fixture.password);
assert.equal(locked.status, 401, 'Five failures lock out even the correct password');
assert.ok(await locked.text() === generic, 'Locked account response remains generic');
const unknown = await login('phase5b-unknown@example.invalid', wrong);
assert.equal(unknown.status, 401);
assert.ok(await unknown.text() === generic, 'Unknown account and locked account share generic responses');
let limited;
for (let attempt = 0; attempt < 10; attempt++) {
  const response = await login('phase5b-unknown@example.invalid', wrong);
  if (response.status === 429) { limited = response; break; }
  assert.equal(response.status, 401);
}
assert.ok(limited, 'Repeated real BFF logins must be rate limited');
assert.match(limited.headers.get('cache-control'), /no-store/);
assert.ok(JSON.stringify(await limited.json()) === '{"error":"rate-limit"}', 'Rate limit response remains generic');
console.log('3/3 real HTTP abuse scenarios passed: fixture lockout, generic enumeration responses, rate limit. Temporary account remains locked for cleanup; login window may need up to 60 seconds.');
