import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { manifest } from './guard.mjs';
import { upstreamHeaders, validateProxyConfig } from './https-proxy.mjs';
import { verifyHttpsPeer } from './https-identity.mjs';
import { assertHttpsPortsAvailable, assertPublicResponse, rehearsalPeerIp } from './https-rehearsal.mjs';
import { createHmac } from 'node:crypto';
test('rehearsal peer addresses stay distinct and reject collisions or untrusted subnets',()=>{
  const network={IPAM:{Config:[{Subnet:'172.20.0.0/16'}]},Containers:{}};
  assert.equal(rehearsalPeerIp(network,'frontend'),'172.20.0.12');
  assert.equal(rehearsalPeerIp(network,'api'),'172.20.0.11');
  assert.throws(()=>rehearsalPeerIp(network,'development'));
  assert.throws(()=>rehearsalPeerIp({...network,Containers:{x:{IPv4Address:'172.20.0.12/16'}}},'frontend'));
  for(const Subnet of ['8.8.8.0/24','172.20.0.1/16','172.20.0.0/30'])
    assert.throws(()=>rehearsalPeerIp({IPAM:{Config:[{Subnet}]}},'frontend'));
});

test('privacy scanner distinguishes empty JavaScript password setters from secrets',()=>{
  assert.doesNotThrow(()=>assertPublicResponse('url.password="";', ['fixture-value']));
  for(const text of ['fixture-value','\\u0066ixture-value','private%40example.invalid'])
    assert.throws(()=>assertPublicResponse(text,['fixture-value','private@example.invalid']));
});
test('privacy scanner rejects connection strings and internal addresses',()=>{
  for(const text of ['Host=internal;Port=5432;Password=unknown','postgresql://role:unknown@internal/db',
    'http://172.19.0.4:8080','portfolio-6c-rehearsal-https-api']) assert.throws(()=>assertPublicResponse(text,[]));
});

test('proxy replaces all forwarding metadata and hop-by-hop headers',()=>{
  const result=upstreamHeaders({host:'evil','x-forwarded-for':'evil','x-forwarded-host':'evil','x-forwarded-proto':'http',
    forwarded:'evil','x-original-for':'evil','x-real-ip':'evil',connection:'x-remove','x-remove':'value',origin:'https://portfolio.example.invalid:55443'},
  'api.example.invalid:55444','::ffff:192.168.65.1');
  assert.deepEqual(result,{host:'api.example.invalid:55444','x-forwarded-host':'api.example.invalid:55444',
    'x-forwarded-for':'192.168.65.1','x-forwarded-proto':'https',origin:'https://portfolio.example.invalid:55443',connection:'close'});
});
test('verified rehearsal proxy replaces forged identity proofs and Vercel headers',()=>{
  const key='test-only-proxy-key';
  const h=upstreamHeaders({'x-portfolio-rehearsal-identity':'forged','x-vercel-forwarded-for':'forged'},
    'portfolio.example.invalid:55443','::ffff:127.0.0.2',key);
  assert.equal(h['x-vercel-forwarded-for'],undefined);
  assert.equal(h['x-portfolio-rehearsal-identity'],createHmac('sha256',key).update('portfolio:rehearsal-ingress:v1\0'+'127.0.0.2').digest('hex'));
});
test('proxy config requires exactly two distinct private targets',()=>{
  assert.doesNotThrow(()=>validateProxyConfig({api:'172.20.0.2',frontend:'172.20.0.3'}));
  for (const config of [{},{api:'8.8.8.8',frontend:'172.20.0.3'},{api:'172.20.0.2',frontend:'172.20.0.2'},
    {api:'127.0.0.1',frontend:'172.20.0.3'},{api:'172.20.0.2',frontend:'172.20.0.3',fallback:'localhost'}])
    assert.throws(()=>validateProxyConfig(config));
});
test('TLS ports fail closed on wildcard, loopback and IPv6 listeners',()=>{
  assert.doesNotThrow(()=>assertHttpsPortsAvailable(''));
  for(const address of ['127.0.0.1:55443','0.0.0.0:55444','[::]:55443'])
    assert.throws(()=>assertHttpsPortsAvailable('TCP '+address+' 0.0.0.0:0 LISTENING 123'));
});
for (const action of ['https-tests','https-auth-tests','https-audit-tests','https-lifecycle-tests','https-rate-tests','https-bff-rate-tests','https-rate-review-tests','https-cache-cold-tests','https-cache-warm-tests','https-cache-publication-tests','https-cache-secure-tests']) for (const project of [undefined,'abdullah-portfolio']) test(action+' rejects project '+project+' before Docker',()=>{
  const env={...process.env,REHEARSAL_DOCKER:'must-not-be-invoked'};
  if(project) env.REHEARSAL_PROJECT=project;else delete env.REHEARSAL_PROJECT;
  const result=spawnSync(process.execPath,['deploy/rehearsal/guard.mjs',action],{env,encoding:'utf8'});
  assert.equal(result.status,1);assert.match(result.stderr,/project/i);assert.ok(!result.stderr.includes('must-not-be-invoked'));
});
const database={instance:'a'.repeat(64),network:'b'.repeat(64)};
const expected={id:'c'.repeat(64),name:manifest.project+'-https-api',image:'sha256:'+'d'.repeat(64),
  labels:{'com.docker.compose.project':manifest.project,'portfolio.rehearsal.instance':database.instance,'portfolio.disposable':'true'},
  env:['PORT=8080'],command:['dotnet','Portfolio.Api.dll'],ports:{},readOnly:true,ip:'172.20.0.3'};
function record(){return {Id:expected.id,Name:'/'+expected.name,Image:expected.image,Config:{Labels:{...expected.labels},Env:[...expected.env]},
  Path:'dotnet',Args:['Portfolio.Api.dll'],HostConfig:{NetworkMode:manifest.network,Privileged:false,PublishAllPorts:false,
    ReadonlyRootfs:true,RestartPolicy:{Name:'no'},PortBindings:{}},Mounts:[],State:{Running:true,Paused:false},
  NetworkSettings:{Networks:{[manifest.network]:{NetworkID:database.network,IPAddress:expected.ip}},Ports:{}}};}
test('independently inspected HTTPS peer contract accepted',()=>assert.doesNotThrow(()=>verifyHttpsPeer(record(),expected,database)));
for(const [label,change] of [
  ['wrong immutable ID',r=>r.Id='e'.repeat(64)],
  ['development project',r=>r.Config.Labels['com.docker.compose.project']='abdullah-portfolio'],
  ['missing disposable identity',r=>delete r.Config.Labels['portfolio.disposable']],
  ['different instance',r=>r.Config.Labels['portfolio.rehearsal.instance']='e'.repeat(64)],
  ['changed IP',r=>r.NetworkSettings.Networks[manifest.network].IPAddress='172.20.0.4'],
  ['foreign network',r=>r.NetworkSettings.Networks[manifest.network].NetworkID='e'.repeat(64)],
  ['unexpected host override',r=>r.HostConfig.ExtraHosts=['api.example.invalid:127.0.0.1']],
  ['unexpected published port',r=>r.HostConfig.PortBindings={'8080/tcp':[{HostIp:'0.0.0.0',HostPort:'5080'}]}],
  ['changed command',r=>r.Args=['--seed']],
  ['changed image',r=>r.Image='sha256:'+'e'.repeat(64)],
  ['unexpected environment',r=>r.Config.Env.push('ConnectionStrings__DefaultConnection=development')],
  ['development volume',r=>r.Mounts.push({Type:'volume',Name:'abdullah-portfolio_postgres_data'})],
  ['privileged container',r=>r.HostConfig.Privileged=true],
]) test('operation and cleanup reject '+label,()=>{const r=record();change(r);assert.throws(()=>verifyHttpsPeer(r,expected,database));});
