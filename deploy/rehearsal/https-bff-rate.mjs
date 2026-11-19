import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

export async function auditBffRate({rateProbe,https,query,gateway,email,password,userId,mutationHeaders,secrets,safe,verify,loginWindow}) {
  let groups=0,requests=0;
  const check=async(label,action)=>{await action();groups++;console.log('PASS BFF rate '+label);};
  const post=(client,body,headers={},role='frontend')=>{
    const r=rateProbe({mode:'tls',role,client,path:'/api/admin/session',body:JSON.stringify(body),
      headers:role==='frontend'?{...mutationHeaders,...headers}:headers});
    requests++;safe(r.text+JSON.stringify(r.headers));return r;
  };
  const absent={email:'absent-bff-rehearsal@example.invalid',password:'Synthetic-invalid!42'};
  const limited=r=>{assert.equal(r.status,429);assert.match(r.headers['cache-control'],/no-store/);
    assert.match(r.headers['retry-after'],/^(?:[1-9]|[1-5][0-9]|60)$/);};
  await check('A exhausts fifteen permits; forged identities cannot escape and Retry-After survives',()=>{
    for(let i=0;i<15;i++)assert.equal(post('127.0.0.2',absent).status,401);
    limited(post('127.0.0.2',absent));
    for(const headers of [
      {'x-forwarded-for':'203.0.113.66','x-admin-client':'v1:'+'a'.repeat(64)},
      {'x-forwarded-for':'203.0.113.66, 198.51.100.2','x-vercel-forwarded-for':'203.0.113.66'},
      {'x-portfolio-rehearsal-identity':'f'.repeat(64),'x-real-ip':'203.0.113.77'},
    ])limited(post('127.0.0.2',absent,headers));
  });
  await check('independent B authenticates, reads session and logs out while A is limited',async()=>{
    assert.equal(query(`SELECT "AccessFailedCount" FROM "AspNetUsers" WHERE "Id"='${userId}';`),'0');
    const r=post('127.0.0.3',{email,password});assert.equal(r.status,200);
    const cookie=r.headers['set-cookie']?.[0].split(';')[0];
    try {
      assert.match(cookie,/^__Host-portfolio-admin=[a-f0-9]{64}$/i);
      secrets.push(cookie,cookie.split('=')[1]);
      verify();const session=await https('frontend','/api/admin/session',{headers:{cookie}});requests++;
      assert.equal(session.status,200);assert.equal(session.authorized,true);safe(session.text);
    } finally {
      verify();const logout=await https('frontend','/api/admin/session',{method:'DELETE',headers:{...mutationHeaders,cookie,'content-length':'2'},body:'{}'});requests++;
      assert.equal(logout.status,200);assert.equal(logout.authorized,true);assert.equal(JSON.parse(logout.text).revoked,true);
    }
  });
  await check('two simulated browsers sharing one observed peer share NAT quota',()=>{
    for(let i=0;i<15;i++)assert.equal(post('127.0.0.4',absent,{'user-agent':i%2?'browser-A':'browser-B'}).status,401);
    limited(post('127.0.0.4',absent,{'user-agent':'browser-B'}));
  });
  await check('unknown backend attribution remains bounded at fifteen',()=>{
    for(let i=0;i<15;i++)assert.equal(post('127.0.0.5',absent,{'x-admin-gateway':gateway},'api').status,401);
    limited(post('127.0.0.5',absent,{'x-admin-gateway':gateway},'api'));
  });
  await check('invalid gateway cannot create partitions or authenticate',()=>{
    for(let i=0;i<3;i++)assert.equal(post('127.0.0.6',{email,password},{'x-admin-client':'v1:'+i.toString(16).padStart(64,'0'),
      ...(i && {'x-admin-gateway':'invalid'})},'api').status,403);
  });
  await check('fresh aggregate window permits exactly sixty then blocks a new client',async()=>{
    // The first gateway-valid request creates the aggregate limiter between these
    // captured timestamps. Align to its next real renewal, not "now + 61" after
    // unrelated tests. Reject results after the earliest next renewal deadline.
    assert.ok(loginWindow.latest>=loginWindow.earliest && loginWindow.latest-loginWindow.earliest<5000);
    const cycle=Math.floor((Date.now()-loginWindow.latest)/60000)+1;
    const renewal=loginWindow.latest+cycle*60000+1000;
    const deadline=loginWindow.earliest+(cycle+1)*60000-250;
    console.log('Waiting for the next observed aggregate window boundary');
    await delay(renewal-Date.now());
    const start=Date.now();
    for(let client=140;client<144;client++)for(let i=0;i<15;i++)
      assert.equal(post('127.0.0.'+client,{}).status,400); // No password work or account lockout.
    limited(post('127.0.0.144',{}));
    const end=Date.now();
    assert.ok(end<deadline,'Aggregate measurement crossed its observed window deadline');
    console.log('Measured sixty-permit window in '+(end-start)+'ms with '+(deadline-end)+'ms safety margin');
  });
  await check('contact still allows five attempts then returns 429 on sixth',()=>{
    for(let i=0;i<6;i++){
      const r=rateProbe({mode:'tls',role:'api',client:'127.0.0.9',path:'/api/contact',headers:{},body:'{}'});requests++;safe(r.text);
      if(i<5)assert.equal(r.status,400);else limited(r);
    }
  });
  // Captured credentials and identifiers are not emitted. Parent auth runner revokes its original session.
  assert.equal(query(`SELECT "AccessFailedCount" FROM "AspNetUsers" WHERE "Id"='${userId}';`),'0');
  console.log(`${groups}/${groups} real BFF HTTPS rate groups passed; ${requests} certificate-verified HTTPS requests; 0 skipped`);
}
