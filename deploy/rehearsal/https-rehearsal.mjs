import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes, X509Certificate } from 'node:crypto';
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { request } from 'node:https';
import { setTimeout as delay } from 'node:timers/promises';
import { manifest, portListeners } from './guard.mjs';
import { rehearseDatabase } from './database-recovery.mjs';
import { verifyHttpsPeer } from './https-identity.mjs';
import { endpoints } from './https-proxy.mjs';
import { createRateProbe, createConcurrentRateProbe } from './rate-probe.mjs';
import { validateCacheMode, cacheDiagnosticsScript, measureCacheRecovery, verifyColdPublication } from './https-cache-investigation.mjs';

const root = resolve(import.meta.dirname,'../..');
const site = 'https://' + endpoints.frontend.host;
const api = 'https://' + endpoints.api.host;
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const proxyCommand = ['sh','-c','while [ ! -f /tmp/ready ]; do sleep 0.2; done; exec node /tmp/https-proxy.mjs'];
const restartableFrontCommand = ['sh','-c','while [ ! -f /work/ready ]; do sleep 0.2; done; cd /work; if [ ! -f .next/BUILD_ID ]; then cp -a /app/node_modules /work/node_modules; node node_modules/next/dist/bin/next build || exit 1; fi; exec node node_modules/next/dist/bin/next start --hostname 0.0.0.0 --port 3000'];
const tcp = () => execFileSync('netstat.exe',['-ano','-p','tcp'],{encoding:'utf8',timeout:15000});

export function rehearsalPeerIp(network,role) {
  const offset={proxy:10,api:11,frontend:12}[role];assert.ok(offset,'Unknown HTTPS role');
  const subnet=network.IPAM?.Config?.find(x=>/^\d+\.\d+\.\d+\.\d+\/\d+$/.test(x.Subnet))?.Subnet;
  assert.ok(subnet,'Missing rehearsal IPv4 subnet');
  const [base,prefix]=subnet.split('/');assert.ok(Number(prefix)>=8 && Number(prefix)<=28);
  const octets=base.split('.').map(Number);assert.ok(octets.every(x=>x>=0&&x<=255));
  assert.ok(octets[0]===10 || octets[0]===172&&octets[1]>=16&&octets[1]<=31 || octets[0]===192&&octets[1]===168);
  const baseNumber=octets.reduce((n,x)=>n*256+x,0);
  assert.equal(baseNumber%(2**(32-Number(prefix))),0,'Invalid subnet boundary');
  const address=baseNumber+offset;
  const ip=[24,16,8,0].map(shift=>(address>>>shift)&255).join('.');
  assert.ok(!Object.values(network.Containers??{}).some(x=>x.IPv4Address?.split('/')[0]===ip),'Rehearsal IP occupied');
  return ip;
}

export function assertHttpsPortsAvailable(snapshot) {
  for (const endpoint of Object.values(endpoints)) assert.equal(portListeners(snapshot,endpoint.port).length,0,'HTTPS port occupied');
}

export function assertPublicResponse(text, secrets) {
  const normalized = text.replace(/\\u([a-f0-9]{4})/gi,(_,n) => String.fromCharCode(parseInt(n,16))).toLowerCase();
  assert.ok(secrets.every(value => !normalized.includes(value.toLowerCase()) && !normalized.includes(encodeURIComponent(value).toLowerCase())), 'Private value in output (redacted)');
  // A JavaScript URL.password assignment is not a credential. Match connection
  // syntax and actual sensitive values, not the generic word "password=".
  assert.ok(!/\b(?:Host|Server)=[^<>"\s]*;(?:Port|Database|Username)=|postgres(?:ql)?:\/\/[^/\s]+@/i.test(normalized), 'Connection string exposed');
  assert.ok(!/portfolio-6c-rehearsal|http:\/\/172\./i.test(normalized),'Internal service address exposed');
}

export async function rehearseHttps(run, inspect, sql, auth, cacheMode) {
  validateCacheMode(cacheMode);
  assertHttpsPortsAvailable(tcp());
  const db = inspect();
  const phase = cacheMode ? 'phase6c07a-'+cacheMode : auth ? 'phase6c05a' : 'phase6c04b';
  const workspace = mkdtempSync(join(root,'.local',phase+'-'));
  const nonce = randomBytes(32).toString('hex');
  const key = randomBytes(32).toString('hex');
  const peers = [];
  const ownedFiles = execFileSync('git',['ls-files','-z','--cached','--others','--exclude-standard','--','frontend/'],{cwd:root,encoding:'utf8'}).split('\0').filter(Boolean);
  const sourceHashes = new Map(ownedFiles.filter(f => existsSync(join(root,f))).map(f => [f,hash(join(root,f))]));
  const buildId = join(root,'frontend','.next','BUILD_ID');
  const buildHash = existsSync(buildId) ? hash(buildId) : null;
  const baseline = JSON.parse(readFileSync(join(root,'.local','privacy-private-values.json'),'utf8').replace(/^\uFEFF/,''));
  assert.ok(baseline.length);
  const secrets = [key,'synthetic-private@example.invalid',...baseline];
  let count = 0;
  const check = async (label, operation) => { await operation(); console.log('PASS '+label); count++; };
  const safe = text => assertPublicResponse(text,secrets);
  const inspectOne = id => JSON.parse(run(['container','inspect',id]))[0];
  let databasePaused = false;
  function verify() {
    const records = peers.map(peer => verifyHttpsPeer(inspectOne(peer.id),peer,db));
    const live = inspect(records, databasePaused);
    for (const field of ['container','instance','network','volumeCreated']) assert.equal(live[field],db[field]);
    const network = JSON.parse(run(['network','inspect',db.network]))[0];
    for (const peer of peers) if (records.find(c => c.Id === peer.id).State.Running)
      assert.equal(network.Containers[peer.id].IPv4Address.split('/')[0],peer.ip);
    return records;
  }
  function create(role,imageTag,settings,command,ports = {},readOnly = true,extraHosts = []) {
    verify();
    const image = JSON.parse(run(['image','inspect',imageTag]))[0];
    assert.match(image.Id,/^sha256:[a-f0-9]{64}$/);
    const labels = {...image.Config.Labels,'com.docker.compose.project':manifest.project,'com.docker.compose.service':role,
      'portfolio.rehearsal':manifest.label,'portfolio.rehearsal.instance':db.instance,'portfolio.disposable':'true','portfolio.rehearsal.https':nonce};
    const env = new Map((image.Config.Env ?? []).map(entry => [entry.slice(0,entry.indexOf('=')),entry.slice(entry.indexOf('=')+1)]));
    for (const [name,value] of Object.entries(settings)) env.set(name,value);
    const peer = {name:manifest.project+'-https-'+role, image:image.Id,labels,env:[...env].map(([k,v])=>k+'='+v),command,ports,readOnly,extraHosts};
    assert.equal(run(['ps','-a','--filter','name=^/'+peer.name+'$','--format','{{.ID}}']),'','Existing HTTPS resource');
    const assignedIp=rehearsalPeerIp(JSON.parse(run(['network','inspect',db.network]))[0],role);
    peer.fixedIp=assignedIp;
    peer.id = run(['container','create','--pull','never','--name',peer.name,'--network',manifest.network,'--ip',assignedIp,
      '--entrypoint',command[0],...(readOnly ? ['--read-only'] : []),'--tmpfs','/tmp',
      ...extraHosts.flatMap(value=>['--add-host',value]),
      ...Object.entries(labels).flatMap(([k,v])=>['--label',k+'='+v]),
      ...Object.entries(ports).flatMap(([p,b])=>['-p',b[0].HostIp+':'+b[0].HostPort+':'+p.split('/')[0]]),
      ...Object.keys(settings).flatMap(k=>['-e',k]),image.Id,...command.slice(1)],settings);
    peers.push(peer);
    verify();
    return peer;
  }
  function start(peer) {
    verify(); run(['container','start',peer.id]);
    const actual = inspectOne(peer.id);
    assert.equal(actual.NetworkSettings.Networks[manifest.network].NetworkID,db.network);
    peer.ip = actual.NetworkSettings.Networks[manifest.network].IPAddress;
    assert.equal(peer.ip,peer.fixedIp,'Rehearsal IP changed on restart');
    verify();
  }
  function copy(peer,file,target) {
    verify();
    if (peer.readOnly) {
      // Docker's archive copy rejects read-only rootfs even for a writable tmpfs.
      // Write through the verified process into tmpfs; key bytes travel only on stdin.
      assert.ok(['/tmp/server.key','/tmp/server.crt','/tmp/https-proxy.mjs','/tmp/proxy-config.json','/tmp/ready'].includes(target));
      run(['exec','-i',peer.id,'node','-e',"require('fs').writeFileSync(process.argv[1],require('fs').readFileSync(0),{mode:0o600})",target],{},readFileSync(file));
    } else run(['cp',file,peer.id+':'+target]);
  }
  async function waitHttp(peer,path) {
    for (let attempt=0;attempt<360;attempt++) {
      verify();
      if (!inspectOne(peer.id).State.Running) throw new Error('Rehearsal service exited: '+peer.name);
      const body = run(['exec',front.id,'node','-e',
        'fetch(process.argv[1]).then(r=>{process.stdout.write(String(r.status));if(r.status!==200)process.exitCode=1}).catch(()=>process.exitCode=1)',
        'http://'+peer.ip+':'+(peer===front?3000:8080)+path],{},undefined,true);
      if (body==='200') return;
      await delay(1000);
    }
    throw new Error('Service readiness timed out: '+peer.name);
  }
  let front;
  let ca;
  function https(role,path,options={}) {
    const url = new URL(path,(role==='frontend'?site:api));
    return new Promise((resolveRequest,reject) => {
      const req = request(url,{ca,servername:url.hostname,lookup:(_host,options,callback)=>options.all ? callback(null,[{address:'127.0.0.1',family:4}]) : callback(null,'127.0.0.1',4),
        // The disposable proxy's upstream timeout is 45s. Outage diagnostics
        // must allow its 502 response to arrive instead of racing that deadline.
        timeout:cacheMode?65000:45000,agent:false,...options},res=>{
        const protocol=res.socket.getProtocol(),authorized=res.socket.authorized;
        let text='';res.setEncoding('utf8');res.on('data',chunk=>text+=chunk);
        res.on('end',()=>resolveRequest({status:res.statusCode,headers:res.headers,text,protocol,authorized}));
      });
      req.on('timeout',()=>req.destroy(new Error('HTTPS request timeout: '+role+' '+url.pathname)));
      req.on('error',reject);req.end(options.body);
    });
  }
  try {
    const openssl = process.env.REHEARSAL_OPENSSL || 'C:\\Program Files\\Git\\usr\\bin\\openssl.exe';
    const certCommand = args => execFileSync(openssl,args,{cwd:workspace,stdio:'pipe',timeout:30000});
    certCommand(['req','-x509','-newkey','rsa:2048','-noenc','-keyout','ca.key','-out','ca.crt','-days','2','-subj','/CN=Disposable Phase 6C CA','-addext','basicConstraints=critical,CA:TRUE','-addext','keyUsage=critical,keyCertSign,cRLSign']);
    certCommand(['req','-new','-newkey','rsa:2048','-noenc','-keyout','server.key','-out','server.csr','-subj','/CN=portfolio.example.invalid']);
    writeFileSync(join(workspace,'server.ext'),'subjectAltName=DNS:portfolio.example.invalid,DNS:api.example.invalid\nbasicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth\n');
    certCommand(['x509','-req','-in','server.csr','-CA','ca.crt','-CAkey','ca.key','-CAcreateserial','-out','server.crt','-days','1','-extfile','server.ext']);
    ca = readFileSync(join(workspace,'ca.crt'));
    await check('temporary CA chain, validity and both SANs',()=>{
      certCommand(['verify','-CAfile','ca.crt','-verify_hostname','portfolio.example.invalid','server.crt']);
      const cert = new X509Certificate(readFileSync(join(workspace,'server.crt')));
      assert.ok(Date.parse(cert.validFrom)<=Date.now() && Date.parse(cert.validTo)>Date.now());
      for (const host of ['portfolio.example.invalid','api.example.invalid']) assert.equal(cert.checkHost(host),host);
    });
    const password = await rehearseDatabase(run,()=>inspect());
    secrets.push(password);
    inspect();
    const contentIdentity = () => {
      verify();
      return sql(db.container,`SELECT
        (SELECT md5(coalesce(string_agg(row_to_json(c)::text,'' ORDER BY "Id"),'')) FROM "ContactMessages" c),
        (SELECT count(*) FROM "AspNetUsers");`);
    };
    // Recovery deliberately retains a synthetic contact message. Preserve it.
    const initialContentIdentity = contentIdentity();
    assert.equal(sql(db.container,'SELECT count(*) FROM "AspNetUsers";'),'0');
    sql(db.container,`BEGIN;
      INSERT INTO "Profiles" ("Id","FullName","TitleEn","TitleTr","BioEn","BioTr","Email","IsPublished","SortOrder") VALUES
      ('00000000-0000-0000-0000-000000000001','Synthetic Profile','Rehearsal EN','Rehearsal TR','Synthetic bio','Sentetik biyografi','synthetic-private@example.invalid',true,0);
      INSERT INTO "ProjectCategories" ("Id","Slug","NameEn","NameTr","IsPublished","SortOrder") VALUES
      ('11111111-2222-4333-8444-555555555555','rehearsal','Rehearsal','Prova',true,0);
      INSERT INTO "Projects" ("Id","Slug","Title","SummaryEn","SummaryTr","DescriptionEn","DescriptionTr","IsFeatured","CategoryId","IsPublished","SortOrder") VALUES
      ('22222222-3333-4444-8555-666666666666','rehearsal-project','Synthetic Rehearsal Project','Synthetic summary','Sentetik ozet','Synthetic description','Sentetik aciklama',true,'11111111-2222-4333-8444-555555555555',true,0);
      COMMIT;`);
    const bindings = Object.fromEntries(Object.values(endpoints).map(e=>[e.port+'/tcp',[{HostIp:'127.0.0.1',HostPort:String(e.port)}]]));
    assertHttpsPortsAvailable(tcp());
    const proxy = create('proxy','abdullah-portfolio-frontend:latest',{REHEARSAL_IDENTITY_KEY:key},proxyCommand,bindings);
    start(proxy); // Waiting for reviewed config; assigned IP is verified before API trust is set.
    const backend = create('api','portfolio-api:phase6c',{
      ConnectionStrings__DefaultConnection:`Host=${manifest.container};Port=5432;Database=${manifest.database};Username=rehearsal_runtime;Password=${password};Timeout=3;Command Timeout=10;Cancellation Timeout=1000`,
      AdminGateway__Key:key,AllowedOrigins__0:site,PORT:'8080',ForwardedProxy__KnownProxies__0:proxy.ip,
      ForwardedProxy__AllowedHosts__0:'api.example.invalid',
      'Logging__LogLevel__Microsoft.AspNetCore.Hosting.Diagnostics':'Information',
    },['dotnet','Portfolio.Api.dll']);
    start(backend);
    front = create('frontend','abdullah-portfolio-frontend:latest',{
      NODE_ENV:'production',NEXT_TELEMETRY_DISABLED:'1',SITE_URL:site,ADMIN_APP_ORIGIN:site,
      API_INTERNAL_BASE_URL:api,NEXT_PUBLIC_API_BASE_URL:api,ADMIN_GATEWAY_KEY:key,
      ADMIN_CLIENT_INGRESS:'rehearsal',NODE_EXTRA_CA_CERTS:'/work/rehearsal-ca.crt',
      ...(cacheMode && {NEXT_PRIVATE_DEBUG_CACHE:'1'}),
    },restartableFrontCommand,{},false,['api.example.invalid:'+proxy.ip]);
    start(front);
    const sources = join(workspace,'source');mkdirSync(sources);
    for (const file of ownedFiles) {
      if (!existsSync(join(root,file)) || file.split('/').some(p=>p.startsWith('.env'))) continue;
      const from = join(root,file), name=relative(join(root,'frontend'),from);
      assert.ok(!name.startsWith('..') && lstatSync(from).isFile() && realpathSync(from)===from);
      mkdirSync(dirname(join(sources,name)),{recursive:true});copyFileSync(from,join(sources,name));
    }
    verify();
    const lock = run(['exec',front.id,'node','-e',"process.stdout.write(require('crypto').createHash('sha256').update(require('fs').readFileSync('/app/package-lock.json')).digest('hex'))"]);
    assert.equal(lock,hash(join(sources,'package-lock.json')),'Local image dependencies must match current lockfile');
    assert.equal(run(['exec',front.id,'node','-p',"require('/app/node_modules/next/package.json').version"]),'16.4.3');
    copy(front,sources,'/work');
    copy(front,join(workspace,'ca.crt'),'/work/rehearsal-ca.crt');
    // Recovery of this investigation only: reuse its independently recovered
    // offline build after an interrupted process, never a development .next.
    const recoveredBuild=join(root,'.local','phase6c07a-recovered-build');
    const reuse=['cold','publication'].includes(cacheMode) && existsSync(recoveredBuild);
    if(reuse) {
      assert.equal(realpathSync(recoveredBuild),recoveredBuild);
      assert.ok(lstatSync(recoveredBuild).isDirectory() && !lstatSync(recoveredBuild).isSymbolicLink());
      const previous=readFileSync(join(root,'.local','phase6c07a-interrupted-measurements.jsonl'),'utf8').trim().split('\n').map(JSON.parse);
      assert.equal(hash(join(recoveredBuild,'BUILD_ID')),previous.find(r=>r.label==='build-before-public-request').diagnostics.buildIdHash);
      assert.ok(!existsSync(join(recoveredBuild,'cache')) && !existsSync(join(recoveredBuild,'server','route-cache')),'Recovered copy must start without runtime caches');
      // Normal build startup copies dependencies inside its missing-BUILD_ID
      // branch. A reused build must receive the same lockfile-verified modules.
      verify();run(['exec',front.id,'cp','-a','/app/node_modules','/work/node_modules']);
      copy(front,recoveredBuild,'/work/.next');
    }
    await waitHttp(backend,'/health/ready');
    writeFileSync(join(workspace,'ready'),'ready');
    for (const file of ['server.key','server.crt']) copy(proxy,join(workspace,file),'/tmp/'+file);
    copy(proxy,join(root,'deploy/rehearsal/https-proxy.mjs'),'/tmp/https-proxy.mjs');
    writeFileSync(join(workspace,'proxy-config.json'),JSON.stringify({frontend:front.ip,api:backend.ip}));
    copy(proxy,join(workspace,'proxy-config.json'),'/tmp/proxy-config.json');
    copy(proxy,join(workspace,'ready'),'/tmp/ready');
    const cacheControls = {
      mode:cacheMode,
      async api(online) {
        assert.equal(typeof online,'boolean');verify();
        if(online) { start(backend); await waitHttp(backend,'/health/ready'); }
        else { run(['container','stop','--time','10',backend.id]);verify(); }
      },
      async restartFrontend() {
        verify();run(['container','stop','--time','10',front.id]);verify();start(front);await waitHttp(front,'/api/health');
      },
      diagnostics() {
        verify();const result=JSON.parse(run(['exec',front.id,'node','-e',cacheDiagnosticsScript]));
        result.frontendStartedAt=inspectOne(front.id).State.StartedAt;
        const logs=run(['logs',backend.id]);
        result.publicApiRequests=(logs.match(/Request starting[^\r\n]*\/api\/(?:profile|projects|experiences|education|skills|social-links|public-settings)/g)??[]).length;
        return result;
      },
      query(statement) {verify();return sql(db.container,statement);},
    };
    if(['cold','secure'].includes(cacheMode)) await cacheControls.api(false);
    copy(front,join(workspace,'ready'),'/work/ready');
    console.log((reuse?'Reusing verified original offline build':'Building isolated Linux Next.js production frontend')+'; verified API '+(['cold','secure'].includes(cacheMode)?'offline':'online'));
    await waitHttp(front,'/api/health');
    if(cacheMode==='secure')await verifyColdPublication({https,verify,safe,controls:cacheControls});
    if(cacheMode && !['publication','secure'].includes(cacheMode)) await measureCacheRecovery({https,verify,safe,controls:cacheControls});
    for (let n=0;n<30;n++) { try { if ((await https('api','/health')).status===200) break; } catch { if(n===29) throw new Error('TLS listener did not become ready'); } await delay(250); }
    await check('trusted TLS handshake and actual backend health/readiness',async()=>{
      for (const path of ['/health','/health/ready']) {
        const r=await https('api',path);assert.equal(r.status,200);assert.equal(r.authorized,true);assert.match(r.protocol,/^TLSv1\.[23]$/);
      }
    });
    await check('untrusted certificate rejected',async()=>assert.rejects(https('api','/health',{ca:undefined}),/certificate|issuer|self.signed/i));
    await check('certificate hostname mismatch rejected',async()=>assert.rejects(https('api','/health',{servername:'wrong.example.invalid'}),/Hostname\/IP|altnames|certificate/i));
    await check('malformed trust material rejected',async()=>assert.rejects(https('api','/health',{ca:Buffer.from('not a certificate')})));
    for (const lang of ['en','tr']) for (const suffix of ['','/projects','/projects/rehearsal-project']) {
      await check('HTTPS '+lang+suffix,async()=>{
        const result=await https('frontend','/'+lang+suffix);assert.equal(result.status,200);safe(result.text+JSON.stringify(result.headers));
        assert.ok(result.text.includes(suffix?'Synthetic Rehearsal Project':'Synthetic Profile'));
        assert.ok(result.text.includes(site+'/'+lang+suffix));assert.ok(!/mailto:|tel:/i.test(result.text));
        assert.equal(result.headers['x-content-type-options'],'nosniff');
      });
    }
    for (const path of ['/api/profile?lang=en','/api/profile?lang=tr','/api/projects?lang=en','/api/projects/rehearsal-project?lang=en']) {
      await check('HTTPS public API '+path,async()=>{const r=await https('api',path);assert.equal(r.status,200);safe(r.text+JSON.stringify(r.headers));assert.equal(r.headers['x-content-type-options'],'nosniff');});
    }
    await check('redirects stay on HTTPS public host without a loop',async()=>{
      const r=await https('frontend','/');assert.ok([307,308].includes(r.status));
      const target=new URL(r.headers.location,site);assert.equal(target.origin,site);assert.equal((await https('frontend',target.pathname)).status,200);
    });
    await check('unknown frontend and API routes are 404',async()=>{for (const role of ['frontend','api']) assert.equal((await https(role,'/not-a-route/unknown')).status,404);});
    await check('incorrect Host rejected on both listeners',async()=>{for (const role of ['frontend','api']) assert.equal((await https(role,'/health',{headers:{host:'evil.example.invalid'}})).status,421);});
    await check('absolute URL is not an open proxy',async()=>assert.equal((await https('api','/health',{path:'http://example.invalid/health'})).status,400));
    for (const origin of [site,'https://evil.example.invalid','http://localhost:3000']) {
      await check('CORS contact preflight '+(origin===site?'allowed':'denied '+origin),async()=>{
        const r=await https('api','/api/contact',{method:'OPTIONS',headers:{origin,'access-control-request-method':'POST','access-control-request-headers':'content-type'}});
        assert.equal(r.status,204);assert.equal(r.headers['access-control-allow-origin'],origin===site?site:undefined);
        assert.equal(r.headers['access-control-allow-credentials'],undefined);
      });
    }
    await check('contact API validates empty input without storing a message',async()=>{
      const r=await https('api','/api/contact',{method:'POST',headers:{origin:site,'content-type':'application/json'},body:'{}'});
      assert.equal(r.status,400);assert.equal(r.headers['access-control-allow-origin'],site);safe(r.text);
    });
    await check('admin security headers, redirect and unauthenticated BFF',async()=>{
      for (const lang of ['en','tr']) {
        const r=await https('frontend','/'+lang+'/admin/login');assert.equal(r.status,200);
        assert.equal(r.headers['x-frame-options'],'DENY');assert.match(r.headers['content-security-policy'],/frame-ancestors 'none'/);
        assert.match(r.headers['cache-control'],/no-store/);assert.equal(r.headers['x-content-type-options'],'nosniff');safe(r.text);
        const locked=await https('frontend','/'+lang+'/admin');assert.equal(locked.status,307);
        const redirect=new URL(locked.headers.location,site);assert.equal(redirect.origin,site);assert.equal(redirect.pathname,'/'+lang+'/admin/login');
      }
      const r=await https('frontend','/api/admin/dashboard');assert.equal(r.status,401);assert.equal(r.headers['set-cookie'],undefined);
    });
    await check('cross-origin admin mutation rejected before authentication',async()=>{
      const r=await https('frontend','/api/admin/session',{method:'POST',headers:{origin:'https://evil.example.invalid','content-type':'application/json','x-admin-request':'1','sec-fetch-site':'cross-site'},body:'{}'});
      assert.equal(r.status,403);assert.equal(r.headers['set-cookie'],undefined);safe(r.text);
    });
    await check('spoofed forwarding headers replaced at the TLS boundary',async()=>{
      const r=await https('api','/health?proxy-spoof-check',{headers:{'x-forwarded-for':'203.0.113.66','x-forwarded-proto':'http','x-forwarded-host':'evil.example.invalid',forwarded:'for=203.0.113.66;proto=http;host=evil.example.invalid','x-original-for':'203.0.113.66','x-real-ip':'203.0.113.66'}});
      assert.equal(r.status,200);
      const records=run(['logs',proxy.id]).split('\n').filter(l=>l.startsWith('{')).map(l=>JSON.parse(l));
      assert.ok(records.length);assert.ok(records.every(r=>r.scheme==='https' && r.client!=='203.0.113.66' && !r.host.includes('evil')));
      const logs=run(['logs',backend.id]);assert.ok(logs.includes('https://'+endpoints.api.host+'/health?proxy-spoof-check'),'API must recognize verified HTTPS forwarding');
    });
    await check('API ignores forwarding from a different real container',()=>{
      verify();run(['exec',front.id,'node','-e',"fetch(process.argv[1],{headers:{'x-forwarded-for':'203.0.113.66','x-forwarded-proto':'https','x-forwarded-host':'api.example.invalid:55444'}}).then(r=>{if(r.status!==200)process.exitCode=1}).catch(()=>process.exitCode=1)",'http://'+backend.name+':8080/health?untrusted-direct']);
      const logs=run(['logs',backend.id]);assert.ok(logs.includes('http://'+backend.name+':8080/health?untrusted-direct'));
      assert.ok(!logs.includes('https://'+endpoints.api.host+'/health?untrusted-direct'));
    });
    if (auth) {
      const query = statement => {
        verify();
        return sql(db.container, statement);
      };
      const provision = (email, password) => {
        verify();
        const target = 'tcp://' + manifest.container + ':5432/' + manifest.database;
        const result = run(['exec','-i',backend.id,'dotnet','Portfolio.Api.dll','--provision-admin'], {},
          [target,email,password,''].join('\n'));
        assert.ok(result.includes('Administrator provisioned.'), 'Production administrator provisioner did not confirm success');
      };
      const lifecycle = {
        async restart(role) {
          assert.ok(['api','frontend'].includes(role), 'Unknown restart target');
          const peer = role === 'api' ? backend : front;
          verify();
          run(['container','stop','--time','10',peer.id]);
          verify();
          run(['container','start',peer.id]);
          verify();
          await waitHttp(peer, role === 'api' ? '/health/ready' : '/api/health');
        },
        async outage(operation) {
          verify();
          run(['container','pause',db.container]);
          databasePaused = true;
          try { verify(); await operation(); }
          finally {
            verify(); // Docker identity remains checkable while SQL is unavailable.
            run(['container','unpause',db.container]);
            databasePaused = false;
            verify(); // Recheck the connected database marker after recovery.
            await waitHttp(backend,'/health/ready');
          }
        },
      };
      const rateProbe = createRateProbe({run, verify, proxy, front, backend, ca});
      const concurrentRateProbe = createConcurrentRateProbe({run, verify, proxy, ca});
      await auth({https, site, api, query, provision, secrets, safe, gateway:key, verify, lifecycle, rateProbe, concurrentRateProbe, cacheControls});
    }
    await check('static client bundles and RSC omit secrets and internal origins',async()=>{
      verify();
      const scanned=run(['exec','-i',front.id,'node','-e',
        "const fs=require('fs');const values=JSON.parse(fs.readFileSync(0,'utf8')).flatMap(v=>[v,encodeURIComponent(v)]);let count=0;for(const p of fs.readdirSync('/work/.next/static',{recursive:true})){if(!/\\.(js|css|json)$/.test(p))continue;const text=fs.readFileSync('/work/.next/static/'+p,'utf8');if(values.some(v=>text.toLowerCase().includes(v.toLowerCase()))||text.includes('portfolio-6c-rehearsal'))process.exit(1);count++;}process.stdout.write(String(count));"],{},JSON.stringify(secrets));
      assert.ok(Number(scanned)>0);console.log('Scanned '+scanned+' static client artifacts');
      const page=await https('frontend','/en');const assets=[...new Set([...page.text.matchAll(/src="([^" ]+\.js[^" ]*)"/g)].map(m=>m[1]))];assert.ok(assets.length);
      for (const path of assets) {const r=await https('frontend',path.replaceAll('&amp;','&'));assert.equal(r.status,200);safe(r.text);}
      const r=await https('frontend','/en?_rsc',{headers:{rsc:'1'}});assert.equal(r.status,200);assert.match(r.headers['content-type'],/text\/x-component/);safe(r.text);
    });
    await check('live Docker identities and loopback-only TLS publication',()=>{
      verify();for(const {port} of Object.values(endpoints)) {const rows=portListeners(tcp(),port);assert.ok(rows.length);assert.ok(rows.every(row=>row[1]==='127.0.0.1:'+port));}
      for(const peer of [front,backend]) assert.deepEqual(inspectOne(peer.id).HostConfig.PortBindings,{});
    });
    await check('recovery contact fixture and administrator count match baseline',()=>assert.equal(contentIdentity(),initialContentIdentity));
    console.log(count+'/'+count+' real HTTPS transport and public checks passed');
  } finally {
    // A failed identity check prevents cleanup. Never delete unknown or replaced resources.
    verify();
    for (const peer of [...peers].reverse()) {
      verify();
      const logs=run(['logs',peer.id]);
      writeFileSync(join(root,'.local',phase+'-'+peer.name.split('-').at(-1)+'.log'),secrets.reduce((text,secret)=>text.replaceAll(secret,'[REDACTED]'),logs));
      if (inspectOne(peer.id).State.Running) { verify(); run(['container','stop','--time','10',peer.id]); }
      verify();run(['container','rm',peer.id]);peers.splice(peers.indexOf(peer),1);
    }
    verify();assertHttpsPortsAvailable(tcp());
    for(const [file,before] of sourceHashes) assert.equal(hash(join(root,file)),before,'Original frontend source changed');
    assert.equal(existsSync(buildId)?hash(buildId):null,buildHash);
    const owned=realpathSync(workspace);assert.equal(dirname(owned),realpathSync(join(root,'.local')));assert.ok(basename(owned).startsWith(phase+'-'));
    rmSync(owned,{recursive:true});console.log('Verified HTTPS peers and temporary keys removed; frontend worktree unchanged');
  }
}
