// Measures production policies unchanged. No limiter resets or trust overrides.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

export async function auditRateLimits({ rateProbe, query, safe, secrets, gateway, userId, email, password,
  https, token, mutationHeaders, verify }) {
  let groups = 0, tlsRequests = 0, internalRequests = 0;
  const check = async (label, action) => { await action(); groups++; console.log('PASS rate ' + label); };
  const withinWindow = start => assert.ok(Date.now() - start < 55000, 'Measurement crossed a fixed-window boundary; do not infer partition identity');
  const post = (mode, client, path, body = '{}', headers = {}, role = 'api') => {
    const r = rateProbe({ mode, client, path, body, headers, role });
    if (mode === 'tls') tlsRequests++; else internalRequests++;
    safe(r.text + JSON.stringify(r.headers));
    assert.equal(r.headers['x-content-type-options'], 'nosniff');
    return r;
  };
  const contact = (client, headers = {}, mode = 'tls', body = '{}') => post(mode, client, '/api/contact', body, headers);
  const limited = r => {
    assert.equal(r.status, 429);
    assert.match(r.headers['cache-control'], /no-store/);
    // BFF deliberately maps failures and does not retain upstream Retry-After.
    assert.ok(Number(r.headers['retry-after']) > 0 && Number(r.headers['retry-after']) <= 60);
  };
  const absent = JSON.stringify({ email: 'absent-6c06a@example.invalid', password: 'Synthetic-invalid-password!42' });
  assert.equal(query(`SELECT count(*) FROM "AspNetUsers" WHERE "Email" = 'absent-6c06a@example.invalid';`), '0');
  const login = (client, body = absent, headers = {}, role = 'api') => post('tls', client, '/api/admin/session', body,
    role === 'api' ? { 'x-admin-gateway': gateway, ...headers } : { ...mutationHeaders, ...headers }, role);
  const forwarded = client => ({ 'x-forwarded-for': client, 'x-forwarded-proto': 'https', 'x-forwarded-host': 'api.example.invalid:55444' });
  const forged = [
    { 'x-forwarded-for': '203.0.113.99' },
    { 'x-forwarded-for': '203.0.113.99, 198.51.100.2' },
    { 'x-forwarded-for': 'not-an-ip' },
    { 'x-forwarded-for': '2001:db8::99' },
    { ...forwarded('198.51.100.99'), 'x-forwarded-proto': 'http', 'x-forwarded-host': 'evil.example.invalid' },
    { forwarded: 'for=203.0.113.99;proto=https', 'x-original-for': '203.0.113.99', 'x-real-ip': '203.0.113.99' },
  ];
  await check('contact: five permits, sixth 429, six external spoof variants remain limited', () => {
    const start = Date.now();
    for (let i = 0; i < 5; i++) assert.equal(contact('127.0.0.2').status, 400);
    limited(contact('127.0.0.2'));
    for (const headers of forged) limited(contact('127.0.0.2', headers));
    withinWindow(start);
  });
  await check('distinct loopback TLS peer has independent contact partition; validation and honeypot preserve data', () => {
    const fixtureEmail = 'phase6c06a-' + randomBytes(16).toString('hex') + '@example.invalid';
    secrets.push(fixtureEmail);
    const body = { name: 'Synthetic Rehearsal', email: fixtureEmail, subject: 'Phase 6C06A disposable', message: 'Synthetic contact rate-limit verification.' };
    const count = () => query(`SELECT count(*) FROM "ContactMessages" WHERE "Email" = '${fixtureEmail}';`);
    assert.equal(count(), '0');
    try {
      assert.equal(contact('127.0.0.3', {}, 'tls', JSON.stringify(body)).status, 201);
      assert.equal(count(), '1');
      assert.equal(contact('127.0.0.3', {}, 'tls', JSON.stringify({ ...body, website: 'bot.example.invalid' })).status, 400);
      assert.equal(contact('127.0.0.3').status, 400);
      assert.equal(count(), '1');
    } finally {
      query(`DELETE FROM "ContactMessages" WHERE "Email" = '${fixtureEmail}' AND "Subject" = 'Phase 6C06A disposable';`);
      assert.equal(count(), '0');
    }
  });
  await check('trusted one-hop chain consumes rightmost identity; caller-controlled left entries cannot reset it', () => {
    const start = Date.now();
    for (let i = 0; i < 6; i++) {
      const headers = { 'x-forwarded-for': `198.51.100.${i + 1}, 203.0.113.40`,
        'x-forwarded-proto': 'http, https', 'x-forwarded-host': 'ignored.example.invalid, api.example.invalid:55444' };
      const r = contact('127.0.0.2', headers, 'trusted-http');
      if (i < 5) assert.equal(r.status, 400); else limited(r);
    }
    limited(contact('127.0.0.2', forwarded('203.0.113.40'), 'trusted-http'));
    assert.equal(contact('127.0.0.2', forwarded('203.0.113.41'), 'trusted-http').status, 400);
    withinWindow(start);
  });
  await check('malformed IP, unequal chain counts and disallowed host retain trusted socket bucket', () => {
    const start = Date.now();
    for (let i = 0; i < 5; i++) assert.equal(contact('127.0.0.2', forwarded('invalid-' + i), 'trusted-http').status, 400);
    limited(contact('127.0.0.2', forwarded('invalid-final'), 'trusted-http'));
    limited(contact('127.0.0.2', forwarded('203.0.113.60, 203.0.113.61'), 'trusted-http'));
    limited(contact('127.0.0.2', { ...forwarded('203.0.113.62'), 'x-forwarded-host': 'evil.example.invalid' }, 'trusted-http'));
    withinWindow(start);
  });
  await check('trusted IPv6 is canonicalized; expanded spelling cannot reset the IPv6 partition', () => {
    const start = Date.now();
    for (let i = 0; i < 5; i++) assert.equal(contact('127.0.0.2', forwarded('2001:db8::1'), 'trusted-http').status, 400);
    limited(contact('127.0.0.2', forwarded('2001:0db8:0000:0000:0000:0000:0000:0001'), 'trusted-http'));
    assert.equal(contact('127.0.0.2', forwarded('2001:db8::2'), 'trusted-http').status, 400);
    withinWindow(start);
  });
  await check('different real container is not trusted: five requests with rotating forged IPs then 429', () => {
    const start = Date.now();
    for (let i = 0; i < 6; i++) {
      const r = contact('127.0.0.2', forwarded('203.0.113.' + (70 + i)), 'untrusted-http');
      if (i < 5) assert.equal(r.status, 400); else limited(r);
    }
    withinWindow(start);
  });
  await check('direct HTTPS login: fifteen permits, sixteenth 429, spoof attempts blocked and second peer independent', () => {
    const start = Date.now();
    for (let i = 0; i < 15; i++) assert.equal(login('127.0.0.20').status, 401);
    limited(login('127.0.0.20'));
    for (const headers of [forged[1], forged[4]]) limited(login('127.0.0.20', absent, headers));
    assert.equal(login('127.0.0.21').status, 401);
    withinWindow(start);
  });
  await check('five bad passwords lock disposable account across client IPs; correct password cannot bypass', () => {
    const saved = JSON.parse(query(`SELECT json_build_object('failures', "AccessFailedCount", 'until', "LockoutEnd") FROM "AspNetUsers" WHERE "Id" = '${userId}';`));
    assert.equal(saved.failures, 0); assert.equal(saved.until, null);
    try {
      for (let i = 0; i < 5; i++) assert.equal(login('127.0.0.30', JSON.stringify({ email, password: password + 'x' })).status, 401);
      const remaining = Number(query(`SELECT extract(epoch FROM ("LockoutEnd" - now())) FROM "AspNetUsers" WHERE "Id" = '${userId}';`));
      assert.ok(remaining > 840 && remaining <= 900);
      assert.equal(login('127.0.0.31', JSON.stringify({ email, password })).status, 401);
    } finally {
      query(`UPDATE "AspNetUsers" SET "AccessFailedCount" = 0, "LockoutEnd" = NULL WHERE "Id" = '${userId}';`);
    }
  });
  await check('BFF login shares frontend socket partition: another TLS peer with valid credentials receives 429', async () => {
    const start = Date.now();
    let permitted = 0, blocked;
    for (let i = 0; i < 16; i++) {
      const r = login('127.0.0.40', absent, {}, 'frontend');
      if (r.status === 429) { blocked = r; break; }
      assert.equal(r.status, 401); permitted++;
    }
    assert.ok(blocked && permitted > 0 && permitted <= 15);
    const legitimate = login('127.0.0.41', JSON.stringify({ email, password }), {}, 'frontend');
    assert.equal(legitimate.status, 429); assert.equal(legitimate.headers['set-cookie'], undefined);
    assert.equal(login('127.0.0.41', absent, forged[4], 'frontend').status, 429);
    console.log('EVIDENCE BFF shared partition: ' + permitted + ' accepted invalid logins before 429; distinct peer valid login 429; Retry-After=' + (legitimate.headers['retry-after'] ?? 'absent'));
    verify();
    const r = await https('frontend', '/api/admin/dashboard', { headers: { cookie: '__Host-portfolio-admin=' + token } });
    tlsRequests++;
    assert.equal(r.status, 200); assert.equal(r.authorized, true); safe(r.text);
    withinWindow(start);
    assert.equal(query(`SELECT "AccessFailedCount" FROM "AspNetUsers" WHERE "Id" = '${userId}';`), '0');
  });
  console.log(`${groups}/${groups} real rate-limit groups passed; ${tlsRequests} verified HTTPS requests; ${internalRequests} isolated internal HTTP probes; 0 skipped`);
}
