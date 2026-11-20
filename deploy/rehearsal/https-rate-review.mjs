import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';

export async function auditRateReview({concurrentRateProbe:burst,rateProbe,https,verify,query,
  gateway,email,password,userId,mutationHeaders,secrets,safe,loginWindow}) {
  let groups=0,requests=0;
  const check=async(label,action)=>{
    try { await action();groups++;console.log('PASS independent rate review '+label); }
    catch(error) { console.error('FAIL independent rate review '+label);throw error; }
  };
  const option=(role,client,headers={},body='{}')=>({mode:'tls',role,client,path:'/api/admin/session',body,
    headers:role==='frontend'?{...mutationHeaders,...headers}:headers});
  const batch=options=>{
    const start=Date.now(),results=burst(options);requests+=results.length;
    assert.ok(Date.now()-start<45000,'Concurrent evidence crossed its conservative time bound');
    for(const r of results){safe(r.text+JSON.stringify(r.headers));assert.match(r.headers['cache-control'],/no-store/);
      if(r.status===429)assert.match(r.headers['retry-after'],/^(?:[1-9]|[1-5][0-9]|60)$/);}
    return results;
  };
  const counts=(results,expected)=>{
    const actual={};for(const r of results)actual[r.status]=(actual[r.status]??0)+1;
    assert.deepEqual(actual,expected);
  };
  const identity=i=>'v1:'+i.toString(16).padStart(64,'0');
  // Parent authentication intentionally made one gateway-rejected request.
  // Let that rejection window expire without restarting or resetting the API.
  console.log('Waiting for inherited rejection window to expire');
  for(let i=0;i<6;i++)await delay(10000);
  await delay(1000);
  await check('missing, invalid and duplicated gateways share one rejection budget',()=>{
    counts(batch(Array.from({length:16},(_,i)=>option('api','127.0.0.20',{
      'x-admin-client':identity(i),authorization:'Bearer '+'e'.repeat(64),
      ...(i%3===1?{'x-admin-gateway':'wrong'}:i%3===2?{'x-admin-gateway':[gateway,gateway]}:{}),
    }))),{403:15,429:1});
  });
  await check('empty, uppercase, repeated and combined attribution cannot reach login',()=>{
    const malformed=['',identity(1).toUpperCase(),[identity(2),identity(3)],identity(4)+', '+identity(5)];
    counts(batch(Array.from({length:16},(_,i)=>option('api','127.0.0.21',{
      'x-admin-gateway':gateway,'x-admin-client':malformed[i%malformed.length],
    }))),{400:15,429:1});
  });
  await check('unknown identities stay bounded despite forged forwarding headers',()=>{
    counts(batch(Array.from({length:16},(_,i)=>option('api','127.0.0.22',{
      'x-admin-gateway':gateway,'x-forwarded-for':'198.51.100.'+(i+1),
    }))),{400:15,429:1});
  });
  await check('twenty simultaneous BFF attempts with duplicate forged identities allow fifteen',()=>{
    counts(batch(Array.from({length:20},(_,i)=>option('frontend','127.0.0.23',{
      'x-admin-client':[identity(i),identity(i+1)],'x-forwarded-for':['198.51.100.1','198.51.100.2'],
      'x-vercel-forwarded-for':'198.51.100.3','x-portfolio-rehearsal-identity':'f'.repeat(64),
      'retry-after':'999999',
    }))),{400:15,429:5});
  });
  await check('legitimate independent client can authenticate and revoke after burst exhaustion',async()=>{
    const r=rateProbe(option('frontend','127.0.0.24',{},JSON.stringify({email,password})));requests++;
    assert.equal(r.status,200);
    const cookie=r.headers['set-cookie']?.[0].split(';')[0];
    try {
      assert.match(cookie,/^__Host-portfolio-admin=[a-f0-9]{64}$/i);secrets.push(cookie,cookie.split('=')[1]);
      verify();const current=await https('frontend','/api/admin/session',{headers:{cookie}});requests++;
      assert.equal(current.authorized,true);assert.equal(current.status,200);safe(current.text);
    } finally {
      verify();const logout=await https('frontend','/api/admin/session',{method:'DELETE',headers:{...mutationHeaders,cookie,'content-length':'2'},body:'{}'});requests++;
      assert.equal(logout.authorized,true);assert.equal(logout.status,200,'Disposable logout must succeed');assert.equal(JSON.parse(logout.text).revoked,true);
    }
    assert.equal(query(`SELECT "AccessFailedCount" FROM "AspNetUsers" WHERE "Id"='${userId}';`),'0');
  });
  await check('concurrent independent clients admit sixty and reject fifteen in one real window',async()=>{
    assert.ok(loginWindow.latest>=loginWindow.earliest && loginWindow.latest-loginWindow.earliest<5000);
    const cycle=Math.floor((Date.now()-loginWindow.latest)/60000)+1;
    const renewal=loginWindow.latest+cycle*60000+1000;
    const deadline=loginWindow.earliest+(cycle+1)*60000-250;
    console.log('Waiting for observed aggregate window renewal');
    // Short waits keep a long renewal from blocking status reporting.
    while(Date.now()<renewal)await delay(Math.min(10000,renewal-Date.now()));
    counts(batch(Array.from({length:75},(_,i)=>option('frontend','127.0.0.'+(30+Math.floor(i/15))))),{400:60,429:15});
    assert.ok(Date.now()<deadline,'Aggregate evidence crossed observed renewal deadline');
  });
  await check('concurrent contact requests retain five-per-minute quota',()=>{
    counts(batch(Array.from({length:6},()=>({...option('api','127.0.0.40'),path:'/api/contact'}))),{400:5,429:1});
  });
  console.log(`${groups}/${groups} independent real HTTPS rate review groups passed; ${requests} requests; 0 skipped`);
}
