
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { manifest, portOccupied, verifyTestService, requireTestProject } from './guard.mjs';

const imageId = 'sha256:' + 'a'.repeat(64);
const db = { instance: 'b'.repeat(64), network: 'c'.repeat(64) };

function api() {
  const bindings = { '8080/tcp': [{ HostIp: '127.0.0.1', HostPort: '55080' }] };
  return {
    Id: 'd'.repeat(64), Name: '/' + manifest.project + '-api', Image: imageId,
    Path: 'dotnet', Args: ['Portfolio.Api.dll'], State: { Running: true, Status: 'running' },
    Config: {
      Image: 'portfolio-api:phase6c',
      Labels: { 'com.docker.compose.project': manifest.project, 'com.docker.compose.service': 'api',
        'portfolio.rehearsal': manifest.label, 'portfolio.disposable': 'true', 'portfolio.rehearsal.instance': db.instance },
      Env: ['ASPNETCORE_ENVIRONMENT=Production', 'PORT=8080', 'ConnectionStrings__DefaultConnection=Host=' +
        manifest.container + ';Port=5432;Database=' + manifest.database + ';Username=rehearsal_user;Password=' + '0'.repeat(64)],
    },
    Mounts: [],
    HostConfig: { NetworkMode: manifest.network, PortBindings: structuredClone(bindings), RestartPolicy: { Name: 'no' } },
    NetworkSettings: { Networks: { [manifest.network]: { NetworkID: db.network } }, Ports: bindings },
  };
}
const verify = (record, allowStopped = false) => verifyTestService(record, 'api', db, imageId, allowStopped);
test('accepts the independently inspected rehearsal API contract', () => assert.doesNotThrow(() => verify(api())));
test('only outage verification accepts a stopped rehearsal API', () => {
  const record = api();
  record.State = { Running: false, Status: 'exited' };
  assert.throws(() => verify(record), /state/);
  assert.doesNotThrow(() => verify(record, true));
});
for (const [name, mutate] of [
  ['development Compose project', c => { c.Config.Labels['com.docker.compose.project'] = 'abdullah-portfolio'; }],
  ['unknown Compose service', c => { c.Config.Labels['com.docker.compose.service'] = 'postgres'; }],
  ['missing label', c => { delete c.Config.Labels['portfolio.disposable']; }],
  ['different rehearsal instance', c => { c.Config.Labels['portfolio.rehearsal.instance'] = 'e'.repeat(64); }],
  ['wrong image', c => { c.Image = 'sha256:' + 'f'.repeat(64); }],
  ['development DB hostname', c => { c.Config.Env[2] = c.Config.Env[2].replace(manifest.container, 'postgres'); }],
  ['development DB name', c => { c.Config.Env[2] = c.Config.Env[2].replace(manifest.database, 'portfolio'); }],
  ['connection override', c => { c.Config.Env.push('CUSTOMCONNSTR_DefaultConnection=other'); }],
  ['duplicate environment key', c => { c.Config.Env.push('port=5080'); }],
  ['unexpected mount', c => { c.Mounts.push({ Type: 'bind' }); }],
  ['foreign Docker network', c => { c.NetworkSettings.Networks[manifest.network].NetworkID = 'e'.repeat(64); }],
  ['development port', c => { c.HostConfig.PortBindings['8080/tcp'][0].HostPort = '5080'; }],
  ['unexpected command', c => { c.Args.push('--ConnectionStrings:DefaultConnection=other'); }],
]) {
  test('rejects ' + name + ' even for outage mode', () => {
    const candidate = api();
    mutate(candidate);
    assert.throws(() => verify(candidate, true), /Rehearsal refused/);
  });
}
test('API restart port conflict is detected without creating a listener', () => {
  assert.equal(portOccupied('  TCP  0.0.0.0:55080  0.0.0.0:0  LISTENING  80', 55080), true);
  assert.equal(portOccupied('  TCP  127.0.0.1:5080  0.0.0.0:0  LISTENING  80', 55080), false);
});
test('project selection is explicit', () => {
  assert.throws(() => requireTestProject(''), /explicitly/);
  assert.throws(() => requireTestProject('abdullah-portfolio'), /explicitly/);
  assert.doesNotThrow(() => requireTestProject(manifest.project));
});
test('real test entry points reject bad targets before executing any Docker command', () => {
  for (const project of ['', 'abdullah-portfolio']) {
    for (const args of [['scripts/test-admin-outage.mjs'], ['scripts/test-admin-http.mjs'],
      ['deploy/rehearsal/guard.mjs', 'backend-tests'], ['deploy/rehearsal/guard.mjs', 'image-tests'],
      ['deploy/rehearsal/guard.mjs', 'frontend-tests'],
      ['deploy/rehearsal/guard.mjs', 'cleanup-admin']]) {
      const result = spawnSync(process.execPath, args, { encoding: 'utf8',
        env: { ...process.env, REHEARSAL_PROJECT: project, REHEARSAL_DOCKER: 'must-not-be-executed' } });
      assert.equal(result.status, 1, args.join(' '));
      assert.match(result.stderr, /set REHEARSAL_PROJECT explicitly/);
    }
  }
});
