import assert from 'node:assert/strict';
import { manifest } from './guard.mjs';

// expected is retained by the creator, not read from user supplied metadata.
// Callers inspect the immutable container ID immediately before every operation.
export function verifyHttpsPeer(actual, expected, database) {
  try {
  assert.match(expected.id, /^[a-f0-9]{64}$/);
  assert.match(database.instance, /^[a-f0-9]{64}$/);
  assert.equal(actual.Id, expected.id);
  assert.equal(actual.Name, '/' + expected.name);
  assert.equal(actual.Image, expected.image);
  assert.deepEqual(actual.Config.Labels, expected.labels);
  assert.equal(actual.Config.Labels['com.docker.compose.project'], manifest.project);
  assert.equal(actual.Config.Labels['portfolio.rehearsal.instance'], database.instance);
  assert.equal(actual.Config.Labels['portfolio.disposable'], 'true');
  assert.deepEqual([...actual.Config.Env].sort(), [...expected.env].sort());
  assert.deepEqual([actual.Path,...actual.Args], expected.command);
  assert.equal(actual.HostConfig.NetworkMode, manifest.network);
  assert.equal(actual.HostConfig.Privileged, false);
  assert.equal(actual.HostConfig.PublishAllPorts, false);
  assert.equal(actual.HostConfig.ReadonlyRootfs, expected.readOnly);
  assert.equal(actual.HostConfig.RestartPolicy.Name, 'no');
  assert.ok(!actual.HostConfig.CapAdd?.length && !actual.HostConfig.VolumesFrom?.length && !actual.HostConfig.Binds?.length);
  assert.deepEqual(actual.HostConfig.PortBindings ?? {}, expected.ports);
  assert.deepEqual(actual.HostConfig.ExtraHosts ?? [], expected.extraHosts ?? []);
  assert.ok(actual.Mounts.every(m => m.Type === 'tmpfs' && m.Destination === '/tmp'));
  assert.deepEqual(Object.keys(actual.NetworkSettings.Networks), [manifest.network]);
  const net = actual.NetworkSettings.Networks[manifest.network];
  if (actual.State.Running) {
    assert.equal(net.NetworkID, database.network);
    assert.equal(net.IPAddress, expected.ip);
    assert.ok(expected.ip);
    for (const [port,binding] of Object.entries(expected.ports)) assert.deepEqual(actual.NetworkSettings.Ports[port],binding);
  }
  assert.equal(actual.State.Paused, false);
  return actual;
  } catch {
    // Assertion diffs for environment records could otherwise print credentials.
    throw new Error('HTTPS rehearsal peer identity mismatch');
  }
}
