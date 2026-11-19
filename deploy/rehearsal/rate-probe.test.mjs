import test from 'node:test';
import assert from 'node:assert/strict';
import { createRateProbe, validateRateProbe } from './rate-probe.mjs';

const valid = { mode: 'tls', client: '127.0.0.2', path: '/api/contact', body: '{}' };
test('rate probe accepts only fixed rehearsal modes, paths and loopback clients', () => {
  for (const mode of ['tls', 'trusted-http', 'untrusted-http']) validateRateProbe({ ...valid, mode });
  for (const change of [{mode:'skip-guard'}, {role:'development'}, {client:'192.168.65.1'},
    {client:'127.0.0.1; echo unsafe'}, {path:'http://localhost:5080/api/contact'}, {path:'/api/admin/projects'},
    {headers:{host:'localhost:5080'}}, {headers:{'content-length':'100'}}, {body:'x'.repeat(4097)},
    {mode:'untrusted-http',role:'frontend'}]) assert.throws(() => validateRateProbe({ ...valid, ...change }));
});
test('identity rejection prevents every transport from invoking Docker exec', () => {
  let invoked = false;
  const probe = createRateProbe({run:()=>{invoked=true;},verify:()=>{throw new Error('identity rejected');}});
  for (const mode of ['tls','trusted-http','untrusted-http']) assert.throws(()=>probe({...valid,mode}),/identity rejected/);
  assert.equal(invoked,false);
});
test('verified TLS transport pins loopback, CA and SNI and sends request data only on stdin', () => {
  let checks = 0;
  const probe = createRateProbe({ verify:()=>checks++, proxy:{id:'verified-proxy'}, ca:Buffer.from('test-ca'),
    run:(args,env,input)=>{
      assert.equal(checks,1); assert.deepEqual(args.slice(0,4),['exec','-i','verified-proxy','node']);
      assert.ok(!args.join(' ').includes('secret-fixture')); assert.deepEqual(env,{});
      const c=JSON.parse(input); assert.equal(c.host,'127.0.0.1');assert.equal(c.port,55444);
      assert.equal(c.servername,'api.example.invalid');assert.equal(c.ca,'test-ca');assert.equal(c.localAddress,'127.0.0.2');
      assert.equal(c.rejectUnauthorized,undefined);
      return JSON.stringify({status:400,authorized:true});
    }});
  probe({...valid,body:'secret-fixture'});
});
for (const [mode, id] of [['trusted-http','verified-proxy'], ['untrusted-http','verified-front']])
  test(mode+' pins the source peer and inspected backend destination', () => {
    let checked = false;
    const probe = createRateProbe({verify:()=>{checked=true;},proxy:{id:'verified-proxy'},front:{id:'verified-front'},
      backend:{ip:'172.20.0.4',name:'verified-backend'},ca:Buffer.from('test-ca'),run:(args,_env,input)=>{
        assert.ok(checked);assert.equal(args[2],id);
        const c=JSON.parse(input);assert.equal(c.host,'172.20.0.4');assert.equal(c.port,8080);
        assert.equal(c.localAddress,undefined);assert.equal(c.tls,false);
        return JSON.stringify({status:400,authorized:null});
      }});
    probe({...valid,mode});
  });
test('TLS response cannot silently downgrade certificate verification', () => {
  const probe=createRateProbe({verify:()=>{},proxy:{id:'verified-proxy'},ca:Buffer.from('test-ca'),
    run:()=>JSON.stringify({status:400,authorized:false})});
  assert.throws(()=>probe(valid),/certificate verification required/);
});
