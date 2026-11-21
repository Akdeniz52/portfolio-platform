// Investigation only: no production route, cache configuration or TTL changes.
import assert from 'node:assert/strict';
import {appendFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {createHash} from 'node:crypto';
import {JSDOM} from '../../frontend/node_modules/jsdom/lib/api.js';

export function validateCacheMode(mode) {assert.ok(mode===undefined || ['cold','warm','publication','secure'].includes(mode),'Unknown cache investigation mode');}
const slug='rehearsal-project';
const id='22222222-3333-4444-8555-666666666666';
const paths=['en','tr'].flatMap(lang=>['','/projects','/projects/'+slug].map(p=>'/'+lang+p)).concat('/sitemap.xml');
const log=(mode,record)=>{
  validateCacheMode(mode);assert.ok(mode);
  const line=JSON.stringify({utc:new Date().toISOString(),...record});
  appendFileSync(resolve('.local','phase6c07a-'+mode+'-measurements.jsonl'),line+'\n');
  console.log('CACHE '+line);
};
export function classifyResponse(path,status,text) {
  if(path==='/sitemap.xml')return {state:status===200?'sitemap':'error',project:text.includes('/projects/'+slug+'</loc>'),deliveredProject:text.includes('/projects/'+slug+'</loc>'),draft:text.includes('Phase6C07A Draft Only')};
  const doc=new JSDOM(text).window.document;
  const visible=[...doc.querySelectorAll('main')].map(n=>n.textContent).join(' ');
  const result={state:status>=500?'error':status===404?'not-found':doc.querySelector('.content-state a.text-link')?'unavailable':'content',
    profile:visible.includes('Synthetic Profile'),revision:visible.includes('Synthetic Profile Revision'),
    project:visible.includes('Synthetic Rehearsal Project'),
    // Streaming can place completed markup outside main until React inserts it.
    // Inspect rendered cards for publication, and the ENTIRE payload for leaks.
    projectCard:[...doc.querySelectorAll('article.project-card')].some(n=>n.textContent.includes('Synthetic Rehearsal Project')),
    streamedCard:[...doc.querySelectorAll('[hidden] article.project-card')].some(n=>n.textContent.includes('Synthetic Rehearsal Project')),
    deliveredProject:text.includes('Synthetic Rehearsal Project'),
    projectContent:/Synthetic Rehearsal Project|Synthetic summary|Sentetik ozet|Synthetic description|Sentetik aciklama/.test(text),
    draft:text.includes('Phase6C07A Draft Only')};
  doc.defaultView.close();return result;
}
// Only public-cache metadata and booleans leave the container. Never serialize
// cache bodies, full fetch URLs, authentication state or process environment.
export const cacheDiagnosticsScript=String.raw`
const fs=require('fs'),p=require('path'),crypto=require('crypto');
const root='/work/.next';const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
const manifest=read(root+'/prerender-manifest.json');const config=read(root+'/required-server-files.json').config;
const result={next:require('/work/node_modules/next/package.json').version,cacheComponents:config.cacheComponents??false,
 buildIdHash:crypto.createHash('sha256').update(fs.readFileSync(root+'/BUILD_ID')).digest('hex'),
 prerendered:Object.entries(manifest.routes).map(([route,v])=>({route,revalidate:v.initialRevalidateSeconds})),
 dynamic:Object.keys(manifest.dynamicRoutes),html:[],data:[]};
// Next 16.4.3 scopes runtime HTML under server/route-cache, outside server/app.
const app=root+'/server';for(const name of fs.readdirSync(app,{recursive:true})){
 if(!['en','tr'].some(lang=>name.endsWith('/'+lang+'.html')||name.includes('/'+lang+'/'))||!name.endsWith('.html')||name.includes('/admin/'))continue;
 const file=p.join(app,name),text=fs.readFileSync(file,'utf8');
 result.html.push({path:name,mtime:fs.statSync(file).mtimeMs,hash:crypto.createHash('sha256').update(text).digest('hex'),
 profile:text.includes('Synthetic Profile'),project:text.includes('Synthetic Rehearsal Project'),unavailable:text.includes('class="text-link" href=""')||text.includes('href="" class="text-link"')});
}
const data=root+'/cache/fetch-cache';if(fs.existsSync(data))for(const name of fs.readdirSync(data)){
 const file=p.join(data,name);if(!fs.statSync(file).isFile())continue;
 const v=read(file);result.data.push({mtime:fs.statSync(file).mtimeMs,kind:v.kind,status:v.data?.status,revalidate:v.revalidate,
 tags:v.tags,bodyNull:v.data?.body==='null',revision:v.data?.body?.includes('Synthetic Profile Revision')??false,
 project:v.data?.body?.includes('Synthetic Rehearsal Project')??false});
}process.stdout.write(JSON.stringify(result));`;

function measurement({https,verify,safe,controls}) {
  const mode=controls.mode;
  return async(label,start=Date.now())=>{
    verify();const health=await https('api','/health/ready');assert.equal(health.authorized,true);
    const rows=[];
    for(const path of paths){
      const begin=Date.now(),r=await https('frontend',path);assert.equal(r.authorized,true);safe(r.text+JSON.stringify(r.headers));
      const row={label,path,elapsedMs:Date.now()-start,durationMs:Date.now()-begin,status:r.status,apiStatus:health.status,
        cache:r.headers['x-nextjs-cache']??null,control:r.headers['cache-control']??null,age:r.headers.age??null,
        ...classifyResponse(path,r.status,r.text),hash:createHash('sha256').update(r.text).digest('hex')};
      log(mode,row);rows.push(row);
    }
    const diagnostics=controls.diagnostics();log(mode,{label,diagnostics});return {rows,diagnostics};
  };
}
async function until(start,seconds){while(Date.now()-start<seconds*1000)await delay(Math.min(10000,seconds*1000-(Date.now()-start)));}

export async function measureCacheRecovery(context) {
  const {controls,https,verify}=context,mode=controls.mode,measure=measurement(context);
  const build=controls.diagnostics();log(mode,{label:'build-before-public-request',diagnostics:build});
  assert.equal(build.next,'16.4.3');assert.equal(build.cacheComponents,false);
  if(mode==='warm')await controls.api(false); // Healthy build; first public runtime request is offline.
  const offline=await measure('first-runtime-offline');
  assert.ok(offline.rows.every(r=>r.apiStatus===502));
  await controls.api(true);const recovered=Date.now();
  log(mode,{label:'API-recovered-primary',epoch:recovered});
  for(const seconds of [0,5,30,120,290,305,310,330,360]){
    await until(recovered,seconds);await measure('primary-recovery-'+seconds,recovered);
  }
  // Primary measurement is now complete. No clear, invalidate or restart occurred.
  if(mode==='warm'){
    await measure('successful-cache-before-outage');await controls.api(false);const outage=Date.now();
    controls.query(`UPDATE "Profiles" SET "FullName"='Synthetic Profile Revision' WHERE "Id"='00000000-0000-0000-0000-000000000001';`);
    try {
      for(const seconds of [0,150,310,315]){await until(outage,seconds);await measure('warm-outage-'+seconds,outage);}
      await controls.api(true);const again=Date.now();log(mode,{label:'API-recovered-after-warm-outage',epoch:again});
      for(const seconds of [0,5,35]){await until(again,seconds);await measure('warm-recovery-'+seconds,again);}
    } finally {
      // Idempotent recovery, still guarded, including failures during the outage.
      await controls.api(true);
      controls.query(`UPDATE "Profiles" SET "FullName"='Synthetic Profile' WHERE "Id"='00000000-0000-0000-0000-000000000001';`);
    }
  }
  const before=controls.diagnostics();await controls.restartFrontend();
  const fresh=await measure('fresh-process-same-build');assert.equal(fresh.diagnostics.buildIdHash,before.buildIdHash);
  verify();assert.equal((await https('api','/health/ready')).status,200);
  console.log('Cache investigation primary measurements complete: '+mode+'; no production source changes');
}

export async function auditCachePublication({https,verify,safe,token,mutationHeaders,cacheControls}) {
  const mode=cacheControls.mode;
  const measure=measurement({https,verify,safe,controls:cacheControls});
  const call=async(path,method='GET',data,authenticated=true,csrf=true)=>{
    verify();const body=data===undefined?undefined:JSON.stringify(data);
    const r=await https('frontend','/api/admin/'+path,{method,headers:{
      ...(authenticated?{cookie:'__Host-portfolio-admin='+token}:{}),
      ...(method!=='GET' && {'content-type':'application/json',...(csrf?mutationHeaders:{})}),
      ...(body && {'content-length':String(Buffer.byteLength(body))}),
    },...(body && {body})});assert.equal(r.authorized,true);return r;
  };
  let findings=0;
  const check=(label,ok)=>{log(mode,{label,securityCheck:ok});if(!ok)findings++;};
  const get=async()=>{const r=await call('projects/'+id);assert.equal(r.status,200);assert.match(r.headers['cache-control'],/no-store/);return JSON.parse(r.text);};
  const original=(await get()).data;
  const save=async(data)=>{
    const current=await get();const r=await call('projects/'+id,'PUT',{data,expectedUpdatedAt:current.updatedAt});
    assert.equal(r.status,200);const result=JSON.parse(r.text);assert.equal(result.saved,true);assert.equal(result.refreshed,true);
  };
  const state=async(label,published)=>{
    const result=await measure(label);
    if(mode==='secure') {
      // Parallel warm reads must observe the same current publication authority.
      const responses=await Promise.all(Array.from({length:3},()=>https('frontend','/sitemap.xml')));
      for(const r of responses) {
        safe(r.text);assert.equal(r.status,result.rows[0].apiStatus===200?200:503);
        assert.equal(r.headers['cache-control'],'no-store');
        assert.equal(r.headers['cdn-cache-control'],'no-store');
        assert.equal(r.headers['vercel-cdn-cache-control'],'no-store');
        if(r.status===200) {
          assert.match(r.headers['content-type'],/application\/xml/);
          const doc=new JSDOM(r.text,{contentType:'application/xml'});
          assert.equal(doc.window.document.documentElement.localName,'urlset');doc.window.close();
          for(const lang of ['en','tr'])assert.equal(r.text.includes('/'+lang+'/projects/'+slug+'</loc>'),published);
        } else assert.equal(r.text,'Sitemap temporarily unavailable');
      }
    }
    for(const row of result.rows){
      if(mode==='secure' && row.path!=='/sitemap.xml') {
        assert.match(row.control,/no-store/);assert.ok(!/s-maxage|stale-while-revalidate/.test(row.control));
        const rsc=await https('frontend',row.path+'?_rsc',{headers:{rsc:'1'}});
        safe(rsc.text);assert.match(rsc.headers['cache-control'],/no-store/);
        const response=await https('frontend',row.path,{method:'HEAD'});
        assert.match(response.headers['cdn-cache-control'],/no-store/);
        assert.match(response.headers['vercel-cdn-cache-control'],/no-store/);
        if(!published)assert.ok(!/Synthetic Rehearsal Project|Synthetic summary|Sentetik ozet|Synthetic description|Sentetik aciklama|Phase6C07A Draft Only/.test(rsc.text));
        if(!published)assert.equal(row.projectContent,false,'Withdrawn summary/description/metadata delivered');
      }
      check(label+' '+row.path+' excludes draft-only data',!row.draft);
      if(published)check(label+' '+row.path+' delivers published project markup',row.project||row.projectCard);
      else check(label+' '+row.path+' excludes unpublished project from entire payload',!row.deliveredProject);
    }
    if(mode==='secure') {
      assert.equal(result.diagnostics.html.length,0,'Public HTML persisted');
      assert.ok(!result.diagnostics.data.some(x=>x.tags?.some(t=>t.startsWith('portfolio:projects:'))),'Project DTO persisted');
      assert.ok(result.diagnostics.data.some(x=>x.tags?.includes('portfolio:profile:en')&&x.revalidate===300),'Safe profile cache lost');
    }
    return result;
  };
  try {
    check('anonymous refresh denied',(await call('refresh','POST',{},false)).status===401);
    check('authenticated refresh without CSRF denied',(await call('refresh','POST',{},true,false)).status===403);
    assert.equal((await call('refresh','POST',{})).status,200);
    await state('published-and-warmed',true);
    if(mode==='secure') for(const lang of ['en','tr']) {
      for(const suffix of ['', '/'+slug]) {
        const r=await https('api','/api/projects'+suffix+'?lang='+lang);
        assert.equal(r.status,200);assert.match(r.headers['cache-control'],/no-store/);
      }
    }
    await save({...original,isPublished:false,descriptionEn:'Phase6C07A Draft Only',descriptionTr:'Phase6C07A Draft Only'});
    await state('BFF-unpublish-immediate',false);
    for(const lang of ['en','tr']){
      const r=await https('api','/api/projects/'+slug+'?lang='+lang);check('API unpublished detail '+lang,r.status===404);
      if(mode==='secure')assert.match(r.headers['cache-control'],/no-store/);
      const rsc=await https('frontend','/'+lang+'/projects/'+slug+'?_rsc',{headers:{rsc:'1'}});
      check('RSC unpublished detail '+lang,!rsc.text.includes('Synthetic Rehearsal Project')&&!rsc.text.includes('Phase6C07A Draft Only'));
    }
    await cacheControls.api(false);
    try {await state('unpublished-then-outage',false);}finally {await cacheControls.api(true);}
    await save({...original,isPublished:true});await state('BFF-republish',true);
    // Race-sensitive case: invalidate an already warmed published detail, then
    // fail the API before any public read can obtain its 404 tombstone.
    await save({...original,isPublished:false});await cacheControls.api(false);
    try {
      await state('unpublish-outage-before-public-read',false);
      if(mode==='secure'){await cacheControls.restartFrontend();await state('unpublished-restart-while-offline',false);}
    }finally {await cacheControls.api(true);}
    await cacheControls.restartFrontend();await state('unpublished-after-process-restart',false);
    const inbox=await call('contact-messages');assert.equal(inbox.status,200);assert.match(inbox.headers['cache-control'],/no-store/);
    const anonymous=await call('contact-messages','GET',undefined,false);
    check('cached private inbox not served anonymously',anonymous.status===401 && !anonymous.text.includes('synthetic-private'));
  } finally {
    await cacheControls.api(true);await save(original);
    assert.equal((await call('refresh','POST',{})).status,200);
  }
  log(mode,{label:'publication-review-complete',findings});
  if(mode==='secure') {
    await state('restored-publication',true);
    assert.equal(findings,0,'Publication confidentiality regression');
  }
  console.log('Publication investigation finished with '+findings+' failed security observations (not silently treated as passes)');
}
