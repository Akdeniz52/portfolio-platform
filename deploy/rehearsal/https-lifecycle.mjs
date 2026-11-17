import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';

export async function rehearseLifecycle({https, query, secrets, safe, userId, email, password, token, tokenHash, mutationHeaders, lifecycle}) {
  let count = 0;
  const extras = [];
  const digest = value => createHash('sha256').update(value).digest('hex').toUpperCase();
  const filter = hash => `WHERE "UserId"='${userId}' AND "TokenHash"='${hash}'`;
  const check = async (label, body) => { await body(); count++; console.log('PASS lifecycle '+label); };
  async function call(surface, path, value, method='GET', body) {
    const response = await https(surface,'/api/admin/'+path,{method,headers:{
      ...(method!=='GET' && mutationHeaders),
      ...(value && (surface==='api' ? {authorization:'Bearer '+value} : {cookie:'__Host-portfolio-admin='+value})),
      ...(body && {'content-length':String(Buffer.byteLength(body))}),
    },...(body && {body})});
    assert.equal(response.authorized,true);
    safe(response.text);
    return response;
  }
  const access = async (value, expected=200) => {
    for(const surface of ['api','frontend']) {
      const r=await call(surface,'dashboard',value);
      assert.equal(r.status,expected,surface+' dashboard');
      assert.match(r.headers['cache-control'],/no-store/);
    }
  };
  async function login() {
    const r=await call('frontend','session',null,'POST',JSON.stringify({email,password}));
    assert.equal(r.status,200);
    const cookie=r.headers['set-cookie']?.[0];
    assert.ok(cookie && /; Secure/i.test(cookie) && /; HttpOnly/i.test(cookie) && /SameSite=Strict/i.test(cookie) && !/; Domain=/i.test(cookie));
    const value=cookie.split(';')[0].split('=')[1];
    assert.match(value,/^[A-F0-9]{64}$/);
    secrets.push(value);extras.push(value);return value;
  }
  async function logout(value) {
    const r=await call('frontend','session',value,'DELETE','{}');
    assert.equal(r.status,200);
    assert.ok(JSON.parse(r.text).revoked);
  }
  const row = hash => query(`SELECT row_to_json(s)::text FROM "AdminSessions" s ${filter(hash)};`);
  const original=row(tokenHash);
  assert.ok(original && !original.includes(token),'Session persisted plaintext token');
  const expired=await login();
  query(`UPDATE "AdminSessions" SET "ExpiresAt"=now()-interval '1 minute' ${filter(digest(expired))};`);
  const revoked=await login(); // Also removes the expired row by the normal login policy.
  await logout(revoked);
  try {
    for(const role of ['api','frontend']) await check(role+' restart preserves session and rejects invalid/expired/revoked sessions',async()=>{
      await access(token);
      await lifecycle.restart(role);
      await access(token);
      assert.equal(row(tokenHash),original,'Session lifetime changed during restart/read');
      await access(randomBytes(32).toString('hex'),401);
      await access(expired,401);await access(revoked,401);
      const csrf=await https('frontend','/api/admin/refresh',{method:'POST',headers:{cookie:'__Host-portfolio-admin='+token,'content-type':'application/json'},body:'{}'});
      assert.equal(csrf.status,403);
    });
    await check('eight-hour fixed expiry is enforced without sliding renewal',async()=>{
      const record=JSON.parse(original);
      assert.equal(Date.parse(record.ExpiresAt)-Date.parse(record.CreatedAt),8*3600000);
      try {
        query(`UPDATE "AdminSessions" SET "ExpiresAt"=now()-interval '1 minute' ${filter(tokenHash)};`);
        await access(token,401);
      } finally { query(`UPDATE "AdminSessions" SET "ExpiresAt"="CreatedAt"+interval '8 hours' ${filter(tokenHash)};`); }
      assert.equal(row(tokenHash),original);
    });
    await check('multiple sessions use per-session revocation and concurrent logout is idempotent',async()=>{
      const second=await login();await access(second);
      await Promise.all([logout(second),logout(second)]);
      await access(second,401);await access(token);
      assert.equal(row(digest(second)),'');
    });
    await check('Identity lockout prevents access for every current account session',async()=>{
      const previous=query(`SELECT coalesce("LockoutEnd"::text,'') FROM "AspNetUsers" WHERE "Id"='${userId}';`);
      assert.equal(previous,'');
      try {
        query(`UPDATE "AspNetUsers" SET "LockoutEnd"=now()+interval '1 hour' WHERE "Id"='${userId}';`);
        await access(token,401);
      } finally { query(`UPDATE "AspNetUsers" SET "LockoutEnd"=NULL WHERE "Id"='${userId}';`); }
      await access(token);
    });
    await check('PostgreSQL outage fails closed and restores existing session without duplication',async()=>{
      const before=query('SELECT count(*) FROM "AdminSessions";');
      await lifecycle.outage(async()=>{
        for(const surface of ['api','frontend']) {
          const r=await call(surface,'dashboard',token);
          assert.ok([500,502,503,504].includes(r.status),'Outage granted access or returned unexpected status');
          assert.ok(!r.headers['set-cookie']);
        }
      });
      await access(token);await access(expired,401);await access(revoked,401);
      assert.equal(row(tokenHash),original);
      assert.equal(query('SELECT count(*) FROM "AdminSessions";'),before);
    });
    await check('gateway, inbox and cache boundaries remain enforced after recovery',async()=>{
      assert.equal((await call('api','session',null,'POST',JSON.stringify({email,password}))).status,403);
      for(const surface of ['api','frontend']) assert.equal((await call(surface,'contact-messages',null)).status,401);
      assert.equal((await call('frontend','refresh',null,'POST','{}')).status,401);
    });
  } finally {
    for(const value of extras) {
      const hash=digest(value);
      if(row(hash)) await logout(value);
      assert.equal(row(hash),'','Extra fixture session remains');
    }
  }
  console.log(count+'/'+count+' real HTTPS lifecycle scenario groups passed');
}
