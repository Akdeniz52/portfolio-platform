// Local-only real BFF checks. The ignored fixture is provisioned explicitly by the CLI.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const origin='http://localhost:3000';
const credentials=JSON.parse((await readFile(new URL('../.local/phase4-test-admin.json',import.meta.url),'utf8')).replace(/^\uFEFF/,''));
let cookie='';let count=0;
async function call(path,method='GET',body,foreign=false){return fetch(origin+'/api/admin/'+path,{method,redirect:'manual',headers:{Origin:foreign?'https://foreign.invalid':origin,'Content-Type':'application/json','X-Admin-Request':'1',...(cookie?{Cookie:cookie}:{})},...(method==='GET'?{}:{body:JSON.stringify(body??{})})});}
function check(value,message){assert.ok(value,message);count++;}
check((await call('dashboard')).status===401,'Anonymous dashboard denied');
check((await call('refresh','POST')).status===401,'Anonymous refresh denied');
check((await call('session','POST',credentials,true)).status===403,'Foreign login blocked');
const login=await call('session','POST',credentials);check(login.status===200,'Real login succeeded');
const header=login.headers.get('set-cookie')??'';check(/httponly/i.test(header)&&/samesite=strict/i.test(header),'Protected cookie');cookie=header.split(';')[0];
check(JSON.stringify(await login.json())==='{"signedIn":true}','No token in login JSON');
const stats=await call('dashboard');check(stats.status===200,'Authenticated dashboard');check((await stats.json()).totalProjects===3,'Real project total');
check((await call('refresh','POST',{},true)).status===403,'Authenticated cross-origin mutation blocked');
check((await call('refresh','POST')).status===200,'Authenticated refresh');
check((await call('contact-messages')).status===200,'Private inbox authorized');
check((await fetch('http://localhost:5080/api/admin/contact-messages')).status===401,'Direct API bypass denied');
check((await call('session','DELETE')).status===200,'Logout');
check((await call('dashboard')).status===401,'Revoked cookie replay denied');
console.log(`${count}/${count} real local BFF checks passed; no credentials or response bodies logged.`);
