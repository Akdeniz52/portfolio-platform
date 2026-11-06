// Only a uniquely named disposable project is written. Existing content is never edited.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const origin='http://localhost:3001';
const fixture=JSON.parse((await readFile(new URL('../.local/phase4-test-admin.json',import.meta.url),'utf8')).replace(/^\uFEFF/,''));
assert.ok(/^phase4-[a-f0-9]{32}@example\.invalid$/.test(fixture.email));
let cookie='', entry, checks=0;
async function admin(path,method='GET',body){const r=await fetch(origin+'/api/admin/'+path,{method,headers:{Origin:origin,'X-Admin-Request':'1','Content-Type':'application/json',Cookie:cookie},...(method==='GET'?{}:{body:JSON.stringify(body??{})})});assert.ok(r.ok,`Admin status ${r.status}`);if(path==='session'&&method==='POST')cookie=r.headers.get('set-cookie').split(';')[0];return r.json();}
const slug='phase-five-seo-'+Date.now();
async function verify(published){const sitemap=await fetch(origin+'/sitemap.xml').then(r=>r.text());for(const lang of ['en','tr']){assert.equal(sitemap.includes('/'+lang+'/projects/'+slug),published);checks++;const page=await fetch(origin+'/'+lang+'/projects/'+slug);assert.equal(page.status,published?200:404);const html=await page.text();assert.equal(html.includes('"@type":"CreativeWork"'),published);checks+=2;}}
try{
 await admin('session','POST',fixture);
 const category=(await admin('project-categories')).items.find(x=>x.data.isPublished);
 entry=(await admin('projects','POST',{data:{title:'Disposable SEO verification',slug,summaryEn:'Temporary SEO test',summaryTr:'Geçici SEO testi',descriptionEn:'Temporary verification only',descriptionTr:'Yalnızca geçici doğrulama',categoryId:category.id,technologies:[],images:[],isPublished:false,isFeatured:false,sortOrder:99999}})).data;
 await verify(false);
 for(const published of [true,false]){entry=(await admin('projects/'+entry.id,'PUT',{data:{...entry.data,isPublished:published},expectedUpdatedAt:entry.updatedAt})).data;await verify(published);}
 console.log(`${checks}/${checks} real publication/sitemap/404/JSON-LD checks passed.`);
}finally{if(entry)await admin('projects/'+entry.id+'?version='+encodeURIComponent(entry.updatedAt),'DELETE');if(cookie)await admin('session','DELETE');}
