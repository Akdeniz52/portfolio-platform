// Low-volume loopback-only synthetic HTTP measurements; never logs response bodies/cookies.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {JSDOM} from '../frontend/node_modules/jsdom/lib/api.js';
const origin='http://localhost:3001', api='http://localhost:5080';
const routes=['/en','/tr','/en/projects','/tr/projects','/en/projects/recomind','/tr/projects/recomind','/en/admin/login'];
let cookie='';
const rows=[];
async function measure(base,path,privatePage=false){
 const times=[];let body,cacheControl;
 for(let i=0;i<6;i++){
  const start=performance.now();
  const r=await fetch(base+path,{headers:privatePage?{Cookie:cookie}:{},signal:AbortSignal.timeout(20000)});
  assert.equal(r.status,200,`${path} status`);body=await r.text();times.push(performance.now()-start);cacheControl=r.headers.get('cache-control');
  if(privatePage)assert.match(cacheControl??'',/no-store/,`${path} must not enter a shared cache`);
 }
 const warm=times.slice(1).sort((a,b)=>a-b);
 const row={path,firstMs:+times[0].toFixed(2),warmMedianMs:+warm[2].toFixed(2),warmMaxMs:+warm[4].toFixed(2),decodedBytes:Buffer.byteLength(body),cacheControl};
 if(base===origin&&!path.startsWith('/api/')){
  const d=new JSDOM(body).window.document;
  const urls=[...new Set([...d.querySelectorAll('script[src]')].map(n=>n.getAttribute('src')))];
  let bytes=0,gzip=0;
  for(const url of urls){assert.ok(url.startsWith('/_next/'));const r=await fetch(origin+url);assert.equal(r.status,200);const b=Buffer.from(await r.arrayBuffer());bytes+=b.length;gzip+=gzipSync(b).length;}
  Object.assign(row,{initialScriptCount:urls.length,initialScriptBytes:bytes,estimatedGzipBytes:gzip});
 }
 rows.push(row);
}
try{
 for(const path of routes)await measure(origin,path);
 for(const resource of ['profile','skills','experiences','education','projects','projects/recomind','social-links'])await measure(api,'/api/'+resource+'?lang=en');
 if(process.argv.includes('--admin')){
  const fixture=JSON.parse((await readFile(new URL('../.local/phase4-test-admin.json',import.meta.url),'utf8')).replace(/^\uFEFF/,''));
  assert.match(fixture.email,/^phase4-[a-f0-9]{32}@example\.invalid$/);
  const r=await fetch(origin+'/api/admin/session',{method:'POST',headers:{Origin:origin,'X-Admin-Request':'1','Content-Type':'application/json'},body:JSON.stringify(fixture)});assert.equal(r.status,200);cookie=r.headers.get('set-cookie').split(';')[0];
  for(const path of ['/en/admin','/en/admin/projects','/api/admin/dashboard','/api/admin/projects'])await measure(origin,path,true);
 }
 console.log(JSON.stringify({note:'Sequential 6 GETs/route, first is process-first only if started fresh; persistent caches may already be warm. Latency includes decoded body. Script gzip is offline estimate, not browser transfer or hydration. No RUM.',rows},null,2));
}finally{
 if(cookie){const r=await fetch(origin+'/api/admin/session',{method:'DELETE',headers:{Origin:origin,'X-Admin-Request':'1','Content-Type':'application/json',Cookie:cookie},body:'{}'});assert.equal(r.status,200);}
}
