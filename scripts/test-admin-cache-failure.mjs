// Local production-runtime fault injection. Application sources/build files are never edited.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile,writeFile,unlink,mkdir} from 'node:fs/promises';
import {createWriteStream} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import { testHttp, rehearsalAdmin } from './rehearsal-http.mjs';
import { requireFaultPort } from '../deploy/rehearsal/guard.mjs';
import {JSDOM} from '../frontend/node_modules/jsdom/lib/api.js';
const root=fileURLToPath(new URL('../',import.meta.url));
const stack = testHttp();
const rehearsalEnv = stack.faultFrontendEnv();
requireFaultPort();
const workspace = path.join(root, '.local/phase6c-frontend');
for (const file of ['.env', '.env.local', '.env.production', '.env.production.local']) {
  await readFile(path.join(workspace, file)).then(
    () => { throw new Error('Fault-injection build directory must not contain environment files'); },
    error => { if (error.code !== 'ENOENT') throw error; });
}
const local=path.join(root,'.local/phase6c-cache-failure');
await mkdir(local,{recursive:true});
const flag=path.join(local,'armed');
const preload=path.join(local,'inject.cjs');
// Hook only the compiled copy of refreshPublicContent, in this child process.
// A changed compiler output fails the test rather than silently skipping injection.
await writeFile(preload,`const Module=require('node:module'),fs=require('node:fs');
const original=Module.prototype._compile;
Module.prototype._compile=function(source,filename){
 if(filename.includes('.next')&&source.includes('revalidateTag)("portfolio",{expire:0})')){
  const pattern=/function (\\w+)\\(\\)\\{(?=\\(0,\\w+\\.revalidateTag\\)\\("portfolio",\\{expire:0\\}\\))/g;
  let count=0;
  source=source.replace(pattern,(match)=>{count++;return match+'if(require("node:fs").existsSync('+JSON.stringify(${JSON.stringify(flag)})+'))throw new Error("Local test revalidation failure");';});
  if(count!==1)throw new Error('Fault injection target changed');
  fs.writeFileSync(${JSON.stringify(path.join(local,'hook-observed'))},'injected');
 }
 return original.call(this,source,filename);
};`);
await unlink(flag).catch(e=>{if(e.code!=='ENOENT')throw e;});
await unlink(path.join(local,'hook-observed')).catch(e=>{if(e.code!=='ENOENT')throw e;});
const origin = 'http://127.0.0.1:55302';
const server = spawn(process.execPath, ['--require', preload, 'node_modules/next/dist/bin/next', 'start', '--hostname', '127.0.0.1', '--port', '55302'], {
  cwd: workspace, env: { ...rehearsalEnv, SystemRoot: process.env.SystemRoot, ADMIN_APP_ORIGIN: origin, NEXT_TELEMETRY_DISABLED: '1' },
  stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
});
let startupError;
server.on('error', error => { startupError = error; });
async function fetch(address, options = {}) {
  if (startupError || !server.pid || server.exitCode !== null) throw new Error('Fault-injection process is unavailable');
  if (new URL(address).origin !== origin) throw new Error('Unsafe fault-injection request');
  if (options.method && options.method !== 'GET') stack.recheck();
  requireFaultPort(server.pid);
  return globalThis.fetch(address, { ...options, redirect: 'manual', signal: AbortSignal.timeout(30000) });
}
const log=createWriteStream(path.join(local,'server.log'));
server.stdout.pipe(log);server.stderr.pipe(log);
let cookie='',entry,version,count=0;
const check=(ok,label)=>{assert.ok(ok,label);count++;console.log('PASS '+label);};
async function request(resource,method='GET',data){const response=await fetch(origin+'/api/admin/'+resource,{method,headers:{Origin:origin,'X-Admin-Request':'1','Content-Type':'application/json',Cookie:cookie},...(method==='GET'?{}:{body:JSON.stringify(data??{})})});return {response,value:await response.json()};}
async function admin(resource,method='GET',data){const result=await request(resource,method,data);assert.ok(result.response.ok,`${method} ${resource}: ${result.response.status}`);return result.value;}
async function publicText(lang){const dom=new JSDOM(await (await fetch(origin+'/'+lang+'/projects/'+entry.data.slug)).text());dom.window.document.querySelectorAll('script').forEach(node=>node.remove());return dom.window.document.body.textContent;}
try{
 for(let attempt=0;;attempt++){try{if((await fetch(origin+'/api/health')).ok)break;}catch{}if(attempt>=60)throw Error('Production server did not start');await new Promise(r=>setTimeout(r,500));}
 const fixture = await rehearsalAdmin();
 const login=await request('session','POST',fixture);assert.equal(login.response.status,200);cookie=login.response.headers.get('set-cookie').split(';')[0];
 const category=(await admin('project-categories')).items.find(x=>x.data.isPublished);assert.ok(category);
 const slug='phase-five-cache-fault-'+Date.now();
 entry=(await admin('projects','POST',{data:{title:slug,slug,summaryEn:'Disposable cache test',summaryTr:'Geçici önbellek testi',descriptionEn:'Disposable test only',descriptionTr:'Yalnızca geçici test',categoryId:category.id,technologies:[],images:[],isPublished:true,isFeatured:false,sortOrder:9999}})).data;
 version=entry.updatedAt;
 const resource='projects/'+entry.id;
 // Establish this process's baseline after earlier tests may have changed the shared build cache.
 // The injected fault is not armed yet; the failing-invalidation assertions below remain unchanged.
 assert.equal((await admin('refresh','POST')).refreshed,true);
 for(const lang of ['en','tr'])assert.ok((await publicText(lang)).includes(entry.data.title),'Warm disposable project '+lang);
 await writeFile(flag,'armed');
 const changed={...entry.data,title:slug+' edited'};
 const saved=await request(resource,'PUT',{data:changed,expectedUpdatedAt:version});
 version=saved.value.data?.updatedAt??version;
 check(saved.response.status===200&&saved.value.saved===true&&saved.value.refreshed===false,'HTTP 200 distinguishes committed mutation from failed invalidation');
 check((await readFile(path.join(local,'hook-observed'),'utf8'))==='injected','Production compiled revalidation function reached injected fault');
 check((await admin(resource)).data.title===changed.title,'Database mutation persisted despite refresh failure');
 for(const lang of ['en','tr']){const html=await publicText(lang);check(!html.includes(changed.title),'Warm public cache remains stale until retry '+lang);}
 const retry=await request('refresh','POST');check(retry.response.status===503,'Failed authenticated retry returns 503');
 await unlink(flag);
 const anonymousCookie=cookie;cookie='';check((await request('refresh','POST')).response.status===401,'Anonymous retry rejected');cookie=anonymousCookie;
 check((await admin('refresh','POST')).refreshed===true,'Authenticated retry succeeds after fault removal');
 for(const lang of ['en','tr'])check((await publicText(lang)).includes(changed.title),'Retry refreshes public localized content '+lang);
}finally{
 await unlink(flag).catch(e=>{if(e.code!=='ENOENT')throw e;});
 try{
  if(entry){const current=await admin('projects/'+entry.id);assert.equal(current.updatedAt,version,'Do not delete a concurrently changed fixture');await admin('projects/'+entry.id+'?version='+encodeURIComponent(version),'DELETE');check((await request('projects/'+entry.id)).response.status===404,'Disposable project removed');}
  if(cookie)await admin('session','DELETE');
 }finally{server.kill();log.end();}
}
console.log(`${count}/${count} production runtime failure assertions passed.`);
