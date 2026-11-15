import { testHttp, rehearsalAdmin } from './rehearsal-http.mjs';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {JSDOM} from '../frontend/node_modules/jsdom/lib/api.js';
const { api, frontend, fetch, adminOrigin } = testHttp();
const origin = frontend;
const fixture = await rehearsalAdmin();
let cookie='',entry,profileOriginal,profileVersion,count=0;
async function admin(path,method='GET',data){const response=await fetch(origin+'/api/admin/'+path,{method,headers:{Origin:adminOrigin,'Content-Type':'application/json','X-Admin-Request':'1',Cookie:cookie},...(method==='GET'?{}:{body:JSON.stringify(data??{})})});assert.ok(response.ok,`Admin ${method} ${path.split('?')[0]}: ${response.status}`);const value=await response.json();if(method==='POST'&&path==='session')cookie=response.headers.get('set-cookie').split(';')[0];if(value.saved)assert.equal(value.refreshed,true,'Committed write must refresh');return value;}
async function page(path){const r=await fetch(origin+path);const dom=new JSDOM(await r.text());dom.window.document.querySelectorAll('script').forEach(s=>s.remove());return dom.window.document.body.textContent;}
function check(condition,label){assert.ok(condition,label);count++;console.log('PASS '+label);}
await admin('session','POST',fixture);
try {
 for(const lang of ['en','tr']) await page('/'+lang);
 const profile=await admin('profile');profileOriginal=structuredClone(profile.data);profileVersion=profile.updatedAt;
 await writeFile(new URL('../.local/phase6c-profile-restore.json',import.meta.url),JSON.stringify(profile));
 const changed={...profile.data,titleEn:'Phase Four cache verification',titleTr:'Phase Four önbellek doğrulaması'};
 let saved=await admin('profile','PUT',{data:changed,expectedUpdatedAt:profileVersion});profileVersion=saved.data.updatedAt;
 for(const lang of ['en','tr'])check((await page('/'+lang)).includes(lang==='en'?changed.titleEn:changed.titleTr),'Fresh profile '+lang);
 const category=(await admin('project-categories')).items.find(x=>x.data.isPublished);
 const data={title:'Phase Four Production Cache Temporary',slug:'phase-four-production-cache-temporary',summaryEn:'Cache summary EN',summaryTr:'Önbellek özeti TR',descriptionEn:'Cache detail EN',descriptionTr:'Önbellek açıklaması TR',categoryId:category.id,technologies:['TypeScript'],images:[],isPublished:false,isFeatured:true,sortOrder:0};
 entry=(await admin('projects','POST',{data})).data;
 await writeFile(new URL('../.local/phase6c-cache-project.json',import.meta.url),JSON.stringify({id:entry.id,slug:data.slug}));
 async function views(visible,title=data.title){for(const lang of ['en','tr']){for(const path of [`/${lang}/projects`,`/${lang}/projects?category=${category.data.slug}`,`/${lang}/projects?page=1`,`/${lang}/projects/${data.slug}`,`/${lang}`])check((await page(path)).includes(title)===visible,`${visible?'Visible':'Hidden'} ${path}`);}}
 await views(false);
 entry=(await admin('projects/'+entry.id,'PUT',{data:{...entry.data,isPublished:true},expectedUpdatedAt:entry.updatedAt})).data;
 await views(true);
 const title='Phase Four Production Cache Edited';entry=(await admin('projects/'+entry.id,'PUT',{data:{...entry.data,title,descriptionEn:'Updated cache detail EN',descriptionTr:'Güncel önbellek açıklaması TR',technologies:['PostgreSQL']},expectedUpdatedAt:entry.updatedAt})).data;
 await views(true,title);
 for(const lang of ['en','tr'])check((await page(`/${lang}/projects/${data.slug}`)).includes(lang==='en'?'Updated cache detail EN':'Güncel önbellek açıklaması TR'),'Fresh localized detail '+lang);
 entry=(await admin('projects/'+entry.id,'PUT',{data:{...entry.data,isPublished:false},expectedUpdatedAt:entry.updatedAt})).data;await views(false,title);
 check((await fetch(api+'/api/projects/'+data.slug)).status===404,'Unpublished API detail 404');
} finally {
 if(entry)await admin('projects/'+entry.id+'?version='+encodeURIComponent(entry.updatedAt),'DELETE');
 if(profileOriginal){const current=await admin('profile');assert.equal(current.updatedAt,profileVersion,'Do not overwrite a concurrent profile edit');await admin('profile','PUT',{data:profileOriginal,expectedUpdatedAt:profileVersion});check(JSON.stringify((await admin('profile')).data)===JSON.stringify(profileOriginal),'Original profile restored');}
 await admin('session','DELETE');
}
console.log(`${count}/${count} local production cache assertions passed.`);
