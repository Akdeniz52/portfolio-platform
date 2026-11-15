import assert from 'node:assert/strict';
import { setTimeout } from 'node:timers/promises';
import { JSDOM } from '../frontend/node_modules/jsdom/lib/api.js';
import { testHttp } from './rehearsal-http.mjs';
const stack = testHttp('outage');
const { frontend: origin, fetch } = stack;
stack.requireApiStopped();
async function read(path) {
  const response = await fetch(origin + path, { signal: AbortSignal.timeout(30000) });
  return new JSDOM(await response.text()).window.document;
}
// Run only after warming /en on a production server, then stopping its API.
const warm = await read('/en');
const biography = warm.querySelector('.bio')?.textContent;
assert.ok(biography, 'Expected a genuine previously cached biography');
const cold = await read(`/en/projects/uncached-outage-${Date.now()}`);
assert.ok(cold.querySelector('.content-state'), 'Uncached unavailable content must have an error state');
assert.equal(cold.querySelector('.detail-copy'), null);
console.log('PASS: cached homepage survives API shutdown; uncached detail shows honest error.');
console.log('Waiting past the real 300-second cache lifetime while API remains stopped...');
await setTimeout(310000);
for (let attempt = 0; attempt < 3; attempt++) {
  stack.requireApiStopped();
  const stale = await read('/en');
  assert.equal(stale.querySelector('.bio')?.textContent, biography, 'Successful content must survive failed revalidation');
  await setTimeout(1500);
}
console.log('PASS: three requests after TTL expiry preserved the successful cached content.');
