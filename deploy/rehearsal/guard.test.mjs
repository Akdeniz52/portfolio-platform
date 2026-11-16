import { test } from 'node:test';
import assert from 'node:assert/strict';
import { manifest as m, validateTarget } from './guard.mjs';
const labels = { 'com.docker.compose.project': m.project, 'portfolio.rehearsal': m.label, 'portfolio.disposable': 'true' };
const target = () => ({ project:m.project, port:m.port, portConflict:false,
  container:{id:'container-id',name:m.container,labels:{...labels},volumeId:'volume-id',networkId:'network-id'},
  volume:{id:'volume-id',name:m.volume,labels:{...labels}}, network:{id:'network-id',name:m.network,labels:{...labels}},
  database:{name:m.database,disposable:true,containerId:'container-id'},
  cleanupIds:{container:'container-id',volume:'volume-id',network:'network-id'} });
test('valid target and exact cleanup accepted', () => { assert.ok(validateTarget(target(),'use')); assert.ok(validateTarget(target(),'cleanup')); });
for (const [name, mutate] of [
 ['development database', t => t.database.name='portfolio'],
 ['development project', t => t.project='abdullah-portfolio'],
 ['missing identity', t => t.database.containerId=''],
 ['mismatched labels', t => t.volume.labels['portfolio.disposable']='false'],
 ['port conflict', t => t.portConflict=true],
 ['unsafe cleanup target', t => t.cleanupIds.volume='development-volume'],
 ['unmarked database', t => t.database.disposable=false],
 ['wrong mounted volume', t => t.container.volumeId='other'],
]) test(name+' rejected', () => { const t=target(); mutate(t); assert.throws(()=>validateTarget(t, name==='unsafe cleanup target'?'cleanup':'use')); });

import { portOccupied, verifyDockerRecords, verifyDatabaseRecord } from './guard.mjs';
const instance = 'a'.repeat(64);
const containerId = 'b'.repeat(64);
const networkId = 'c'.repeat(64);
const mount = '/var/lib/postgresql/data';
const binding = { '5432/tcp': [{ HostIp: '127.0.0.1', HostPort: String(m.port) }] };
function records() {
  const base = { ...labels, 'portfolio.rehearsal.instance': instance };
  return [
    { Id: containerId, Name: '/' + m.container, State: { Running: true },
      Config: { Image: 'postgres:17-bookworm', Labels: { ...base, 'com.docker.compose.service': 'postgres' }, Volumes: { [mount]: {} } },
      HostConfig: { NetworkMode: m.network, PortBindings: structuredClone(binding) },
      Mounts: [{ Type: 'volume', Name: m.volume, RW: true, Source: '/docker/volume', Destination: mount }],
      NetworkSettings: { Networks: { [m.network]: { NetworkID: networkId } }, Ports: structuredClone(binding) },
    },
    { Name: m.volume, Driver: 'local', Scope: 'local', Mountpoint: '/docker/volume', CreatedAt: '2026-11-15T00:00:00Z',
      Labels: { ...base, 'com.docker.compose.volume': 'rehearsal_data' } },
    { Id: networkId, Name: m.network, Driver: 'bridge', Scope: 'local', Containers: { [containerId]: {} },
      Labels: { ...base, 'com.docker.compose.network': 'rehearsal' } },
  ];
}
const verify = entries => verifyDockerRecords(...entries, { running: true });
test('accepts matching Docker inspection records', () => assert.equal(verify(records()), instance));
test('paused Docker resource may hide active ports but must retain its configured loopback binding', () => {
  const evidence = records();
  const [container] = evidence;
  container.State.Paused = true;
  container.NetworkSettings.Ports = {};
  assert.throws(() => verify(evidence), /pause state/);
  const paused = () => verifyDockerRecords(...evidence, { running: true, paused: true });
  assert.equal(paused(), instance);
  container.HostConfig.PortBindings['5432/tcp'][0].HostIp = '0.0.0.0';
  assert.throws(paused, /port binding mismatch/);
});
for (const [name, mutate] of [
  ['missing container labels', ([c]) => { delete c.Config.Labels; }],
  ['unrelated Compose network', ([,, n]) => { n.Labels['com.docker.compose.project'] = 'abdullah-portfolio'; }],
  ['foreign volume generation', ([, v]) => { v.Labels['portfolio.rehearsal.instance'] = 'd'.repeat(64); }],
  ['missing volume creation time', ([, v]) => { delete v.CreatedAt; }],
  ['development volume mounted', ([c]) => { c.Mounts[0].Name = 'abdullah-portfolio_postgres_data'; }],
  ['extra network client', ([,, n]) => { n.Containers.unexpected = {}; }],
  ['wildcard port mapping', ([c]) => { c.HostConfig.PortBindings['5432/tcp'][0].HostIp = '0.0.0.0'; }],
]) test('live record check rejects ' + name, () => {
  const evidence = records();
  mutate(evidence);
  assert.throws(() => verify(evidence), /Rehearsal refused/);
});

const marker = 'phase-6c-01a-disposable:' + instance + ':12345';
const dbLine = (comment = marker, database = m.database, host = '', system = '12345') =>
  [database, 'rehearsal_user', host, '', comment, system].join('|');
test('accepts a socket identity and matching persisted cluster ID', () => {
  assert.equal(verifyDatabaseRecord(dbLine(), instance), '12345');
});
for (const [name, output] of [
  ['missing marker', dbLine('')], ['wrong marker', dbLine('foreign')], ['development database', dbLine(marker, 'portfolio')],
  ['incorrect connection', dbLine(marker, m.database, '192.0.2.1')], ['copied marker', dbLine(marker, m.database, '', '12346')],
]) test('database probe rejects ' + name, () => assert.throws(() => verifyDatabaseRecord(output, instance), /PostgreSQL identity/));
test('passive port inspection detects loopback, wildcard and IPv6 listeners', () => {
  for (const [host, peer] of [['127.0.0.1', '0.0.0.0'], ['0.0.0.0', '0.0.0.0'], ['[::]', '[::]']]) {
    assert.ok(portOccupied(' TCP ' + host + ':55432 ' + peer + ':0 LISTENING 123'));
  }
  assert.equal(portOccupied(' TCP 127.0.0.1:55431 0.0.0.0:0 LISTENING 123'), false);
});
