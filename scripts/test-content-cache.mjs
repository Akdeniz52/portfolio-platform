// Production-mode invalidation checks, using only uniquely named disposable content.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {JSDOM} from '../frontend/node_modules/jsdom/lib/api.js';
const origin='http://localhost:3001';
const fixture=JSON.parse((await readFile(new URL('../.local/phase4-test-admin.json',import.meta.url),'utf8')).replace(/^\uFEFF/,''));
assert.match(fixture.email,/^phase4-[a-f0-9]{32}@example\.invalid$/);
let cookie='',checks=0;
async function admin(path,method='GET',data){
 const r=await fetch(origin+'/api/admin/'+path,{method,headers:{Origin:origin,'Content-Type':'application/json','X-Admin-Request':'1',Cookie:cookie},...(method==='GET'?{}:{body:JSON.stringify(data??{})})});
 assert.ok(r.ok,`${method} ${path.split('?')[0]} status ${r.status}`);
 if(path==='session'&&method==='POST')cookie=r.headers.get('set-cookie').split(';')[0];
 const value=await r.json();if(value.saved)assert.equal(value.refreshed,true);return value;
}
async function checkPublic(name,visible){for(const lang of ['en','tr']){
 const r=await fetch(origin+'/'+lang);assert.equal(r.status,200);
 const doc=new JSDOM(await r.text()).window.document;doc.querySelectorAll('script').forEach(n=>n.remove());
 assert.equal(doc.body.textContent.includes(name),visible,`${lang} content visibility`);checks++;
}}
try{
 await admin('session','POST',fixture);
 for(const [resource,field] of [['experiences','company'],['skills','name']]){
  let entry;
  const name='Perf fixture '+Date.now();
  try{
   const template=(await admin(resource)).items[0];assert.ok(template);
   await checkPublic(name,false);
   entry=(await admin(resource,'POST',{data:{...template.data,[field]:name,isPublished:true,sortOrder:9999}})).data;
   await checkPublic(name,true);
   entry=(await admin(resource+'/'+entry.id,'PUT',{data:{...entry.data,[field]:name+' edited'},expectedUpdatedAt:entry.updatedAt})).data;
   await checkPublic(name+' edited',true);
   entry=(await admin(resource+'/'+entry.id,'PUT',{data:{...entry.data,isPublished:false},expectedUpdatedAt:entry.updatedAt})).data;
   await checkPublic(name,false);
  }finally{if(entry)await admin(resource+'/'+entry.id+'?version='+encodeURIComponent(entry.updatedAt),'DELETE');}
 }
 console.log(`${checks}/${checks} EN/TR disposable experience/skill cache checks passed.`);
}finally{if(cookie)await admin('session','DELETE');}
