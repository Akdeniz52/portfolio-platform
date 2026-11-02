// Local-only privacy verification. Never print matched values or response bodies.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { JSDOM } from '../frontend/node_modules/jsdom/lib/api.js';
const root = path.resolve(import.meta.dirname, '..');
const origin = process.env.TEST_FRONTEND_URL ?? 'http://localhost:3001';
const api = process.env.TEST_API_URL ?? 'http://localhost:5080';
for (const address of [origin, api]) assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(address).hostname), 'Only local verification is allowed.');
function decode(buffer) {
  return buffer.toString(buffer[0] === 0xff && buffer[1] === 0xfe ? 'utf16le' : 'utf8').replace(/^\uFEFF/, '').trim();
}
// Ignored file captured locally before profile sanitization; never commit it or embed it in test fixtures.
const values = JSON.parse(decode(await readFile(path.join(root, '.local/privacy-private-values.json')))) ?? [];
assert.ok(values.length > 0 && values.every(value => typeof value === 'string' && value.length > 0), 'A private local baseline is required; do not commit its values.');
const contactPattern = /[\w.+-]+@[\w.-]+\.[a-z]{2,}|mailto:|tel:|\+\d[\d ().-]{8,}\d|\b05\d{9}\b/i;
function assertPrivateAbsent(text, category) {
  const normalized = text.replace(/\\u([\da-f]{4})/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(?:64|x40);/gi, '@').toLowerCase();
  assert.ok(!values.some(value => value && (normalized.includes(value.toLowerCase()) || normalized.includes(encodeURIComponent(value).toLowerCase()))), `${category}: private value detected (redacted)`);
}
async function get(address, headers) {
  const response = await fetch(address, { headers, signal: AbortSignal.timeout(30000) });
  return { response, text: await response.text() };
}
const assets = new Set();
test('public API contracts, nested content, errors and inbox privacy in EN/TR', async () => {
  for (const lang of ['en', 'tr']) {
    for (const endpoint of ['profile','social-links','experiences','education','skills','projects','projects/recomind','projects/blog-application']) {
      const {response, text} = await get(`${api}/api/${endpoint}?lang=${lang}`);
      assert.equal(response.status, 200, 'Public API request failed.');
      assertPrivateAbsent(text, 'API JSON');
      assert.ok(!contactPattern.test(text), 'Public API contains contact details (redacted).');
      if (endpoint === 'profile') assert.deepEqual(Object.keys(JSON.parse(text)).sort(), ['avatarUrl','bio','fullName','id','location','resumeUrl','title']);
    }
    for (const endpoint of ['profile?lang=invalid','projects/unknown-privacy-project','contact-messages','admin/messages','admin/users','contact']) {
      const {response, text} = await get(`${api}/api/${endpoint}`);
      assert.ok([400,404,405].includes(response.status));
      assertPrivateAbsent(text, 'Error/inbox response');
      assert.ok(!contactPattern.test(text), 'Error/inbox response contains contact details (redacted).');
    }
  }
});
test('HTML, metadata, inline hydration and explicit RSC responses exclude private contact details', async () => {
  for (const lang of ['en','tr']) {
    for (const route of [`/${lang}`,`/${lang}/projects`,`/${lang}/projects/recomind`,`/${lang}/projects/blog-application`]) {
      const {response,text} = await get(origin + route);
      assert.equal(response.status, 200);
      assertPrivateAbsent(text, 'HTML/metadata/hydration');
      const document = new JSDOM(text).window.document;
      assert.equal(document.querySelectorAll('a[href^="mailto:"],a[href^="tel:"]').length, 0);
      assert.ok(!contactPattern.test(document.body.textContent ?? ''), 'Rendered page contains contact details (redacted).');
      assertPrivateAbsent(document.head.outerHTML, 'SEO');
      for (const node of document.querySelectorAll('script[src],link[href]')) {
        const url = new URL(node.getAttribute('src') ?? node.getAttribute('href'), origin);
        if (url.origin === new URL(origin).origin && (url.pathname.startsWith('/_next/static/') || url.pathname.endsWith('.svg'))) assets.add(url.href);
      }
      if (route === `/${lang}`) {
        const contact = document.querySelector('#contact');
        assert.ok(contact?.querySelector('form input[type=email]'), 'Sender email field must remain.');
        const contactLinks = [...contact.querySelectorAll('a')];
        assert.equal(contactLinks.length, 1);
        assert.ok(contactLinks[0].href.includes('linkedin.com/in/'));
        assert.equal(document.querySelectorAll('footer a[href*="github.com"]').length, 0);
      }
      const flight = await get(origin + route + '?_rsc=privacy-check', {RSC: '1'});
      assert.equal(flight.response.status, 200);
      assertPrivateAbsent(flight.text, 'RSC response');
      assert.ok(!/mailto:|tel:/i.test(flight.text), 'RSC contains a direct private contact channel.');
    }
  }
});
test('client-visible assets contain no private values', async () => {
  assert.ok(assets.size > 0, 'HTML asset discovery must run first.');
  for (const address of assets) {
    const response = await fetch(address, {signal: AbortSignal.timeout(30000)});
    assert.equal(response.status, 200, 'Referenced public asset failed.');
    assertPrivateAbsent(Buffer.from(await response.arrayBuffer()).toString('utf8'), 'Public asset');
  }
});
test('source/configuration/docs and generated static bundles contain no private literals', async () => {
  const excluded = new Set(['node_modules','.local','.tools','.cache','.git','bin','obj','.next']);
  let count = 0;
  async function walk(directory, exclusions) {
    for (const entry of await readdir(directory, {withFileTypes: true})) {
      if (exclusions.has(entry.name)) continue;
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) await walk(file, exclusions);
      else if (entry.isFile()) {
        const buffer = await readFile(file);
        assertPrivateAbsent(buffer.toString('utf8'), 'Source/static artifact');
        if (/\.(?:tsx?|cs|md|json|ya?ml|mjs|ps1|sql|svg|txt)$/.test(file) || entry.name.startsWith('.env'))
          assertPrivateAbsent(decode(buffer), 'Text/configuration');
        count++;
      }
    }
  }
  await walk(root, excluded);
  await walk(path.join(root,'frontend/.next/static'), new Set());
  assert.ok(count > 50);
});
