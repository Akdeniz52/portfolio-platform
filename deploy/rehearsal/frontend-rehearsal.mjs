import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { JSDOM } from '../../frontend/node_modules/jsdom/lib/api.js';
import { validateDeploymentEnvironment } from '../../frontend/scripts/validate-deployment-env.mjs';
import { portListeners } from './guard.mjs';

const root = resolve(import.meta.dirname, '../..');
const local = join(root, '.local');
const source = join(root, 'frontend');
const port = 55300;
const apiPort = 55080;
const origin = 'http://127.0.0.1:' + port;
const api = 'http://127.0.0.1:' + apiPort;
const site = 'https://portfolio.example.invalid';
const slug = 'rehearsal-project';
const privateEmail = 'synthetic-private@example.invalid';
const sha = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const listeners = target => portListeners(execFileSync('netstat.exe', ['-ano','-p','tcp'], {encoding:'utf8',timeout:15000}), target);

function portRefusesConnection(target) {
  return new Promise((success, failure) => {
    const socket = connect({ host:'127.0.0.1', port:target });
    socket.setTimeout(2000, () => socket.destroy(new Error('Port probe timed out')));
    socket.once('connect', () => { socket.destroy(); failure(new Error('Unexpected service on rehearsal port ' + target)); });
    socket.once('error', error => error.code === 'ECONNREFUSED' ? success() : failure(error));
  });
}

function copySources(workspace) {
  const files = [...new Set(execFileSync('git', ['ls-files','-z','--cached','--others','--exclude-standard','--','frontend/'],
    { cwd:root, encoding:'utf8' }).split('\0').filter(Boolean))];
  for (const file of files) {
    const from = resolve(root, file);
    if (!existsSync(from) || file.split('/').some(part => part.startsWith('.env'))) continue;
    const name = relative(source, from);
    assert.ok(name && !name.startsWith('..') && lstatSync(from).isFile() && realpathSync(from) === from, 'Unexpected frontend source path');
    const to = join(workspace, name);
    mkdirSync(dirname(to), {recursive:true});
    copyFileSync(from, to);
    assert.equal(sha(to), sha(from), 'Snapshot differs from current worktree');
  }
  return files.length;
}

function runNode(workspace, env, args, label) {
  const result = spawnSync(process.execPath, args, {cwd:workspace,env,encoding:'utf8',timeout:240000,maxBuffer:4*1024*1024,windowsHide:true});
  const output = (result.stdout ?? '') + (result.stderr ?? '');
  writeFileSync(join(local, 'phase6c04a-' + label + '.log'), output.replaceAll(env.ADMIN_GATEWAY_KEY, '[REDACTED]'));
  assert.equal(result.status, 0, label + ' failed; see its local log');
  return output;
}

async function serve(workspace, env, label, verify) {
  assert.equal(listeners(port).length, 0, 'Frontend rehearsal port is in use');
  await portRefusesConnection(port);
  const child = spawn(process.execPath, ['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],
    {cwd:workspace,env,stdio:['ignore','pipe','pipe'],windowsHide:true});
  let output = '';
  child.stdout.on('data', data => { output += data; });
  child.stderr.on('data', data => { output += data; });
  const finished = new Promise(resolve => child.once('close', resolve));
  let spawnError;
  child.on('error', error => { spawnError = error; });
  try {
    for (let attempt=0; ; attempt++) {
      if (spawnError) throw spawnError;
      if (child.exitCode !== null || attempt >= 45) throw new Error('Rehearsal frontend did not start');
      const entries = listeners(port);
      if (entries.length) {
        assert.equal(entries.length, 1);
        assert.equal(entries[0][1], '127.0.0.1:' + port);
        assert.equal(Number(entries[0][4]), child.pid, 'Unexpected listener process');
        break;
      }
      await delay(250);
    }
    await verify();
  } finally {
    if (child.exitCode === null && child.pid) child.kill();
    await finished;
    writeFileSync(join(local, 'phase6c04a-' + label + '.log'), output.replaceAll(env.ADMIN_GATEWAY_KEY, '[REDACTED]'));
    assert.equal(listeners(port).length, 0, 'Rehearsal frontend port still in use');
  }
  return output;
}

export async function rehearseFrontend(withBackend) {
  assert.equal(listeners(apiPort).length, 0, 'API port in use before offline build');
  await portRefusesConnection(apiPort);
  const workspace = mkdtempSync(join(local, 'phase6c04a-'));
  const before = sha(join(source,'next-env.d.ts'));
  const devId = join(source,'.next','BUILD_ID');
  const devBuild = () => existsSync(devId) ? sha(devId) : null;
  const beforeDev = devBuild();
  const key = randomBytes(32).toString('hex');
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => /^(PATH|SystemRoot|WINDIR|TEMP|TMP|COMSPEC|PATHEXT|NUMBER_OF_PROCESSORS)$/i.test(name)));
  Object.assign(env, { SITE_URL:site, ADMIN_APP_ORIGIN:site, API_INTERNAL_BASE_URL:api,
    NEXT_PUBLIC_API_BASE_URL:api, ADMIN_GATEWAY_KEY:key, NEXT_TELEMETRY_DISABLED:'1' });
  const privacyFile = readFileSync(join(local,'privacy-private-values.json'));
  const baseline = JSON.parse(privacyFile.toString(privacyFile[0] === 255 ? 'utf16le' : 'utf8').replace(/^\uFEFF/,''));
  assert.ok(baseline.length && baseline.every(value => typeof value === 'string' && value), 'Private baseline required');
  const sensitive = [key,privateEmail,...baseline].flatMap(value => [value,encodeURIComponent(value)]).map(value => value.toLowerCase());
  function privateAbsent(text) {
    const normalized = text.replace(/\\u([a-f0-9]{4})/gi, (_,n) => String.fromCharCode(parseInt(n,16))).replace(/&#(?:64|x40);/gi,'@').toLowerCase();
    assert.ok(!sensitive.some(value => normalized.includes(value)), 'Private value found (redacted)');
  }
  function configChecks() {
    const deploy = {...env,API_INTERNAL_BASE_URL:'https://api.example.invalid',NEXT_PUBLIC_API_BASE_URL:'https://api.example.invalid'};
    validateDeploymentEnvironment(deploy);
    for (const name of ['SITE_URL','ADMIN_APP_ORIGIN','API_INTERNAL_BASE_URL','NEXT_PUBLIC_API_BASE_URL','ADMIN_GATEWAY_KEY']) {
      assert.throws(() => validateDeploymentEnvironment({...deploy,[name]:undefined}), new RegExp(name));
    }
    assert.throws(() => validateDeploymentEnvironment(env), /API_INTERNAL_BASE_URL/);
    assert.throws(() => validateDeploymentEnvironment({...deploy,NEXT_PUBLIC_API_BASE_URL:'https://fixture:fixture@api.example.invalid'}), /NEXT_PUBLIC_API_BASE_URL/);
    assert.equal(new URL(env.NEXT_PUBLIC_API_BASE_URL).origin, api);
  }
  const tests = [];
  async function check(label, body) { await body(); tests.push(label); console.log('PASS ' + label); }
  async function get(path, headers) {
    const response = await fetch(origin + path, {headers, redirect:'manual', signal:AbortSignal.timeout(20000)});
    const text = await response.text();
    privateAbsent(text + JSON.stringify([...response.headers]));
    return {response,text};
  }
  function metadata(doc, lang, suffix) {
    assert.equal(doc.documentElement.lang,lang);
    assert.equal(doc.querySelector('[rel=canonical]')?.href,site+'/'+lang+suffix);
    for (const locale of ['en','tr','x-default']) assert.equal(doc.querySelector('[hreflang="'+locale+'"]')?.href,
      site+'/'+(locale==='x-default'?'en':locale)+suffix);
  }
  try {
    await check('deployment inputs, missing settings and credential-free public URL', configChecks);
    const files = copySources(workspace);
    const dependencies = spawnSync('robocopy.exe',[join(source,'node_modules'),join(workspace,'node_modules'),'/E','/XJ','/R:0','/W:0','/NFL','/NDL','/NJH','/NJS'],{encoding:'utf8',windowsHide:true});
    assert.ok(dependencies.status >= 0 && dependencies.status < 8, 'Dependency snapshot failed');
    console.log('Frontend Next.js ' + JSON.parse(readFileSync(join(workspace,'node_modules/next/package.json'),'utf8')).version + ', ' + files + ' worktree paths');
    const next = 'node_modules/next/dist/bin/next';
    runNode(workspace,env,[next,'typegen'],'typegen');
    runNode(workspace,env,['node_modules/typescript/bin/tsc','--noEmit'],'typecheck');
    runNode(workspace,env,['node_modules/eslint/bin/eslint.js','.'],'lint');
    const testsOutput = runNode(workspace,env,['node_modules/vitest/vitest.mjs','run','--reporter=dot'],'vitest');
    console.log(testsOutput.split(/\r?\n/).map(line => line.replace(/\x1b\[[0-9;]*m/g,''))
      .filter(line => /Test Files|Tests\s+\d/.test(line)).join('\n'));
    await portRefusesConnection(apiPort);
    runNode(workspace,env,[next,'build'],'build');
    await portRefusesConnection(apiPort);
    await check('offline build isolated from development artifacts', () => {
      assert.ok(existsSync(join(workspace,'.next','BUILD_ID')));
      assert.equal(sha(join(source,'next-env.d.ts')),before);
      assert.equal(devBuild(),beforeDev);
    });
    let publicUrlFound = false;
    const devOrigin = /https?:\/\/(?:localhost|127\.0\.0\.1):(?:3000|5080)\b/i;
    for (const asset of readdirSync(join(workspace,'.next','static'),{recursive:true})) {
      if (!/\.(js|css|json)$/.test(asset)) continue;
      const text = readFileSync(join(workspace,'.next','static',asset),'utf8');
      privateAbsent(text);
      assert.ok(!devOrigin.test(text),'Development origin in static asset');
      publicUrlFound ||= text.includes(api);
    }
    await check('client artifacts use the build-time API URL and omit known private values', () => assert.ok(publicUrlFound));
    const dist = join(workspace,'.next');
    const pristine = join(workspace,'.next-pristine');
    cpSync(dist,pristine,{recursive:true,filter: path => basename(path) !== 'cache' && basename(path) !== 'turbopack'});
    const offline = await serve(workspace,env,'offline', async () => {
      for (const lang of ['en','tr']) for (const suffix of ['','/projects','/projects/'+slug]) {
        await check('offline '+lang+suffix, async () => {
          const {response,text} = await get('/'+lang+suffix);
          const doc = new JSDOM(text).window.document;
          assert.equal(response.status,200);
          assert.ok(doc.querySelector('.content-state a.text-link'));
          assert.ok(!doc.querySelector('.detail-copy'));
        });
      }
      await check('offline sitemap fails without advertising invented content', async () => {
        const {response,text} = await get('/sitemap.xml');
        assert.equal(response.status,500);
        assert.ok(!text.includes('<loc>'));
      });
    });
    privateAbsent(offline);
    await withBackend(key, async () => {
      const previous = await serve(workspace,env,'warm-after-offline', async () => {
        const {response,text} = await get('/en');
        assert.equal(response.status,200);
        const doc = new JSDOM(text).window.document;
        const stale = Boolean(doc.querySelector('.content-state a.text-link'));
        assert.ok(stale || doc.body.textContent.includes('Synthetic Profile'));
        console.log('First request with API restored: '+ (stale ? 'cached unavailable HTML' : 'fresh API content') +
          ' (Next cache: ' + (response.headers.get('x-nextjs-cache') ?? 'no header') + ')');
      });
      privateAbsent(previous);
      renameSync(dist,join(workspace,'.next-used'));
      renameSync(pristine,dist);
      const online = await serve(workspace,env,'online', async () => {
        for (const lang of ['en','tr']) for (const suffix of ['','/projects','/projects/'+slug]) {
          await check('online '+lang+suffix, async () => {
            const path = '/'+lang+suffix;
            const {response,text} = await get(path);
            assert.equal(response.status,200,'HTML '+path);
            assert.equal(response.headers.get('x-content-type-options'),'nosniff');
            const doc = new JSDOM(text).window.document;
            metadata(doc,lang,suffix);
            assert.ok(!doc.querySelector('.content-state a.text-link'));
            const body = doc.body.textContent;
            assert.ok(body.includes(suffix ? 'Synthetic Rehearsal Project' : 'Synthetic Profile'));
            assert.equal(doc.querySelectorAll('a[href^="mailto:"],a[href^="tel:"]').length,0);
            const data = [...doc.querySelectorAll('script[type="application/ld+json"]')].map(n => JSON.parse(n.textContent));
            assert.deepEqual(data.map(item => item['@type']),suffix === '' ? ['Person'] : suffix === '/projects' ? [] : ['CreativeWork']);
            // With only the RSC header, Next.js 16 expects the empty cache-key value.
            const flight = await get(path+'?_rsc',{RSC:'1'});
            assert.equal(flight.response.status,200,'RSC '+path);
            assert.match(flight.response.headers.get('content-type') ?? '',/text\/x-component/);
            assert.ok(flight.text.includes(suffix ? 'Synthetic Rehearsal Project' : 'Synthetic Profile'));
            assert.ok(!/mailto:|tel:/i.test(flight.text));
            const repeat = await get(path);
            assert.equal(repeat.response.status,200);
            assert.ok(repeat.text.includes(suffix ? 'Synthetic Rehearsal Project' : 'Synthetic Profile'));
          });
        }
        await check('Next.js rejects a mismatched RSC cache key', async () => {
          const {response} = await get('/en?_rsc=wrong',{RSC:'1'});
          assert.equal(response.status,307);
          assert.equal(response.headers.get('location'),'/en?_rsc');
        });
        await check('unknown route and nonexistent published project return 404', async () => {
          assert.equal((await get('/not-a-portfolio-route/unknown')).response.status,404);
          assert.equal((await get('/en/projects/rehearsal-unknown')).response.status,404);
        });
        await check('robots protects admin routes and advertises the canonical sitemap', async () => {
          const {response,text} = await get('/robots.txt');
          assert.equal(response.status,200);
          for (const route of ['/en/admin','/tr/admin','/diagnostics','/api/']) assert.ok(text.includes('Disallow: '+route));
          assert.ok(text.includes('Sitemap: '+site+'/sitemap.xml'));
        });
        await check('online sitemap contains only expected localized routes and published details', async () => {
          const {response,text} = await get('/sitemap.xml');
          assert.equal(response.status,200);
          const xml = new JSDOM(text,{contentType:'text/xml'}).window.document;
          assert.deepEqual([...xml.querySelectorAll('loc')].map(n => n.textContent).sort(),
            ['en','tr'].flatMap(lang => ['','/projects','/projects/'+slug].map(p => site+'/'+lang+p)).sort());
        });
        for (const lang of ['en','tr']) {
          await check(lang+' admin routes are protected and uncached', async () => {
            const locked = await get('/'+lang+'/admin');
            assert.equal(locked.response.status,307);
            assert.equal(new URL(locked.response.headers.get('location'),origin).pathname,'/'+lang+'/admin/login');
            const login = await get('/'+lang+'/admin/login');
            assert.equal(login.response.status,200);
            assert.match(login.response.headers.get('cache-control') ?? '',/no-store/);
            assert.match(login.response.headers.get('x-robots-tag') ?? '',/noindex/);
            assert.equal(login.response.headers.get('x-frame-options'),'DENY');
            assert.match(login.response.headers.get('content-security-policy') ?? '',/frame-ancestors 'none'/);
          });
        }
        await check('unauthenticated BFF returns 401 without a session cookie', async () => {
          const {response} = await get('/api/admin/dashboard');
          assert.equal(response.status,401);
          assert.equal(response.headers.get('set-cookie'),null);
          assert.match(response.headers.get('cache-control') ?? '',/no-store/);
        });
      });
      privateAbsent(online);
      await check('online server logs have no unexpected errors', () => {
        assert.ok(!/TypeError:|Unhandled|ECONNREFUSED|Error:/.test(online), 'Unexpected online server error');
      });
    });
    await check('repository next-env and development BUILD_ID unchanged; ports released', async () => {
      assert.equal(sha(join(source,'next-env.d.ts')),before);
      assert.equal(devBuild(),beforeDev);
      await portRefusesConnection(port);
      await portRefusesConnection(apiPort);
    });
    console.log(tests.length + '/' + tests.length + ' frontend rehearsal checks passed');
  } finally {
    const owned = realpathSync(workspace);
    assert.equal(dirname(owned),realpathSync(local));
    assert.ok(basename(owned).startsWith('phase6c04a-'));
    rmSync(owned,{recursive:true});
  }
}
