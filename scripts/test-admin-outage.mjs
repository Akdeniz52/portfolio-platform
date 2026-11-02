import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {JSDOM} from '../frontend/node_modules/jsdom/lib/api.js';
const docker=process.env.LOCAL_DOCKER_CLI??'docker';
const compose=(...args)=>execFileSync(docker,['compose',...args],{stdio:'pipe'});
compose('start','api');
await new Promise(r=>setTimeout(r,5000));
const warm=await fetch('http://localhost:3001/en').then(r=>r.text());
assert.ok(new JSDOM(warm).window.document.querySelector('.bio')?.textContent,'Warm real biography before stopping API');
try {
 compose('stop','api');
 await import('./test-frontend-outage.mjs');
} finally {compose('start','api');}
await new Promise(r=>setTimeout(r,5000));
assert.equal((await fetch('http://localhost:5080/health/ready')).status,200);
assert.equal((await fetch('http://localhost:3001/tr')).status,200);
console.log('PASS: API restarted and public access recovered.');
