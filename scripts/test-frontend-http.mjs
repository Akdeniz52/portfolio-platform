import assert from 'node:assert/strict';
import { test } from 'node:test';
import { JSDOM } from '../frontend/node_modules/jsdom/lib/api.js';
const origin = process.env.TEST_FRONTEND_URL ?? 'http://localhost:3001';
const api = process.env.TEST_API_URL ?? 'http://localhost:5080';
async function page(path) {
  const response = await fetch(origin + path, { signal: AbortSignal.timeout(30000) });
  return { response, document: new JSDOM(await response.text()).window.document };
}
test('root defaults to English', async () => {
  const response = await fetch(origin, { redirect: 'manual' });
  assert.equal(response.status, 307); assert.equal(response.headers.get('location'), '/en');
});
for (const locale of ['en', 'tr']) {
  test(`${locale}: server-rendered profile, skills, experience, education and published projects match API`, async () => {
    const { response, document } = await page('/' + locale);
    assert.equal(response.status, 200); assert.equal(document.documentElement.lang, locale);
    const profile = await (await fetch(`${api}/api/profile?lang=${locale}`)).json();
    assert.equal(document.querySelector('.bio').textContent, profile.bio);
    for (const [endpoint, selector, field] of [['skills', '.skill-card h3', 'name'], ['experiences', '.experience-title strong', 'company'], ['education', '.education-card h3', 'institution']]) {
      const data = await (await fetch(`${api}/api/${endpoint}?lang=${locale}`)).json();
      assert.deepEqual([...document.querySelectorAll(selector)].map(element => element.textContent), data.map(item => item[field]));
    }
    const projects = await (await fetch(`${api}/api/projects?lang=${locale}&pageSize=2`)).json();
    assert.deepEqual([...document.querySelectorAll('.project-info h3')].map(element => element.textContent), projects.items.map(item => item.title));
    assert.equal(document.querySelectorAll('.contact-form input, .contact-form textarea').length, 5);
    assert.equal(document.querySelectorAll('h1').length, 1);
    assert.ok(!document.body.textContent.includes('Personal Portfolio Platform'));
  });
  test(`${locale}: category filter and project details use real API content`, async () => {
    const { document } = await page(`/${locale}/projects?category=recommendation`);
    assert.deepEqual([...document.querySelectorAll('.project-info h3')].map(element => element.textContent), ['RecoMind']);
    const detail = await page(`/${locale}/projects/recomind`);
    const data = await (await fetch(`${api}/api/projects/recomind?lang=${locale}`)).json();
    assert.equal(detail.document.querySelector('.detail-copy p').textContent, data.description);
    assert.ok(detail.document.title.startsWith('RecoMind'));
  });
  test(`${locale}: out-of-range page is truthful and can navigate back`, async () => {
    const { document } = await page(`/${locale}/projects?page=2`);
    assert.equal(document.querySelectorAll('.project-card').length, 0);
    assert.ok(document.querySelector('.pagination a[href]'));
  });
  test(`${locale}: unpublished and unknown project return 404 with noindex`, async () => {
    for (const slug of ['personal-portfolio-platform', 'does-not-exist-phase3', 'INVALID_SLUG']) {
      const { response, document } = await page(`/${locale}/projects/${slug}`);
      assert.equal(response.status, 404);
      assert.ok(document.querySelector('meta[name="robots"][content*="noindex"]'));
      assert.equal(document.querySelectorAll('.detail-copy').length, 0);
    }
  });
}
