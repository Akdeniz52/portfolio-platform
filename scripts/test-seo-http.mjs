import { testHttp } from './rehearsal-http.mjs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {JSDOM} from '../frontend/node_modules/jsdom/lib/api.js';
const { api, frontend, fetch } = testHttp();
const origin = frontend;
// Test-only SITE_URL; no request is made to this reserved domain.
const site='https://portfolio.example.invalid';
for(const lang of ['en','tr']) for(const suffix of ['', '/projects', '/projects/recomind', '/projects/blog-application', '/projects?page=2&category=web']) {
  test(`${lang}${suffix}: canonical, alternates, sharing and structured data`, async()=>{
    const response=await fetch(origin+'/'+lang+suffix); assert.equal(response.status,200);
    const doc=new JSDOM(await response.text()).window.document;
    assert.equal(doc.querySelector('link[rel=canonical]')?.getAttribute('href'),site+'/'+lang+suffix);
    for(const language of ['en','tr','x-default']) assert.equal(doc.querySelector(`link[hreflang="${language}"]`)?.getAttribute('href'),site+'/'+(language==='x-default'?'en':language)+suffix);
    assert.ok(doc.title); assert.ok(doc.querySelector('meta[name=description]')?.content);
    if(suffix==='/projects'){assert.ok(doc.querySelector('article h2'));assert.equal(doc.querySelectorAll('article h3').length,0);}
    assert.ok(doc.querySelector('meta[property="og:title"]')?.content);
    assert.ok(doc.querySelector('meta[name="twitter:title"]')?.content);
    assert.ok(!doc.querySelector('meta[name=robots]')?.content.includes('noindex'));
    const data=[...doc.querySelectorAll('script[type="application/ld+json"]')].map(n=>JSON.parse(n.textContent));
    assert.equal(data.length,suffix===''||suffix.startsWith('/projects/')?1:0);
    if(data.length){assert.ok(['Person','CreativeWork'].includes(data[0]['@type']));assert.ok(!Object.keys(data[0]).some(k=>/email|telephone|password|token/i.test(k)));}
  });
}
test('sitemap matches real published API data and robots protects internal routes',async()=>{
  const response=await fetch(origin+'/sitemap.xml');assert.equal(response.status,200);
  const xml=await response.text();const doc=new JSDOM(xml,{contentType:'text/xml'}).window.document;
  const urls=[...doc.querySelectorAll('loc')].map(n=>n.textContent);
  const expected=[];
  for(const lang of ['en','tr']){expected.push(site+'/'+lang,site+'/'+lang+'/projects');const data=await fetch(api+'/api/projects?lang='+lang+'&pageSize=50').then(r=>r.json());expected.push(...data.items.map(p=>site+'/'+lang+'/projects/'+p.slug));}
  assert.deepEqual(urls.sort(),expected.sort());
  const robots=await fetch(origin+'/robots.txt').then(r=>r.text());
  for(const path of ['/en/admin','/tr/admin','/diagnostics','/api/'])assert.ok(robots.includes('Disallow: '+path));
  assert.ok(robots.includes('Sitemap: '+site+'/sitemap.xml'));
});
