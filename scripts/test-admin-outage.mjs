import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { JSDOM } from '../frontend/node_modules/jsdom/lib/api.js';
import { testHttp } from './rehearsal-http.mjs';

const stack = testHttp('outage');
const warm = await stack.fetch(stack.frontend + '/en').then(r => r.text());
assert.ok(new JSDOM(warm).window.document.querySelector('.bio')?.textContent, 'Warm real biography before stopping API');

stack.stopApi();
try {
  await import('./test-frontend-outage.mjs');
} finally {
  stack.startApi();
}
for (let attempt = 0; ; attempt++) {
  try {
    if ((await stack.fetch(stack.api + '/health/ready', { signal: AbortSignal.timeout(2000) })).status === 200) break;
  } catch (error) {
    if (attempt >= 30) throw error;
  }
  assert.ok(attempt < 30, 'Verified API did not recover readiness');
  await delay(1000);
}
assert.equal((await stack.fetch(stack.frontend + '/tr')).status, 200);
console.log('PASS: rehearsal API restarted and public access recovered.');
