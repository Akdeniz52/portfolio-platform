export const manifest = Object.freeze({
  project: 'portfolio-6c-rehearsal', database: 'portfolio_6c_disposable',
  container: 'portfolio-6c-rehearsal-postgres', volume: 'portfolio-6c-rehearsal-data',
  network: 'portfolio-6c-rehearsal-network', port: 55432,
  label: 'phase-6c-01a',
});
const reject = () => { throw new Error('Rehearsal identity validation failed'); };
// Inputs must come from fresh Docker inspection and a query to the connected database.
export function validateTarget(target, operation) {
  if (!['use', 'cleanup'].includes(operation) || !target || target.project !== manifest.project ||
      target.database?.name !== manifest.database || target.database?.disposable !== true ||
      target.database?.containerId !== target.container?.id || !target.container?.id ||
      !target.volume?.id || !target.network?.id || target.port !== manifest.port ||
      (operation === 'use' && target.portConflict !== false)) reject();
  for (const [kind, expected] of [['container', manifest.container], ['volume', manifest.volume], ['network', manifest.network]]) {
    const resource = target[kind];
    if (resource.name !== expected || resource.labels?.['com.docker.compose.project'] !== manifest.project ||
        resource.labels?.['portfolio.rehearsal'] !== manifest.label || resource.labels?.['portfolio.disposable'] !== 'true') reject();
  }
  if (target.container.volumeId !== target.volume.id || target.container.networkId !== target.network.id) reject();
  if (operation === 'cleanup' && (target.cleanupIds?.container !== target.container.id ||
      target.cleanupIds?.volume !== target.volume.id || target.cleanupIds?.network !== target.network.id)) reject();
  return true;
}


const image = 'postgres:17-bookworm';
const username = 'rehearsal_user';
const dataPath = '/var/lib/postgresql/data';
const projectLabel = 'com.docker.compose.project';
const instanceLabel = 'portfolio.rehearsal.instance';
const isId = value => /^[a-f0-9]{64}$/.test(value ?? '');
const requireIdentity = (condition, reason) => {
  if (!condition) throw new Error('Rehearsal refused: ' + reason);
};
const fields = (obj, expected) => JSON.stringify(Object.keys(obj ?? {}).sort()) === JSON.stringify([...expected].sort());
const lines = value => value ? value.split(/\r?\n/) : [];
const labelsMatch = (labels, instance) => labels?.[projectLabel] === manifest.project &&
  labels?.['portfolio.rehearsal'] === manifest.label && labels?.['portfolio.disposable'] === 'true' &&
  labels?.[instanceLabel] === instance;

import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { closeSync, openSync, unlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const directory = dirname(fileURLToPath(import.meta.url));

function dockerClient() {
  const executable = process.env.REHEARSAL_DOCKER || 'docker';
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    !/^(COMPOSE_|DOCKER_HOST$|DOCKER_CONTEXT$|REHEARSAL_)/i.test(key)));
  env.COMPOSE_DISABLE_ENV_FILE = '1';
  function invoke(args, extra = {}) {
    try {
      return execFileSync(executable, args, {
        env: { ...env, ...extra }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000,
      }).trim();
    } catch {
      // Docker config and inspect may contain credentials.
      const command = args[0] === '--host' ? args.slice(2) : args;
      throw new Error('Docker command failed: ' + command.slice(0, 2).join(' '));
    }
  }
  const context = invoke(['context', 'show']);
  const endpoint = invoke(['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}', context]);
  requireIdentity(process.platform === 'win32' &&
    /^npipe:\/\/\/\/\.\/pipe\/(dockerDesktopLinuxEngine|docker_engine)$/.test(endpoint), 'expected a local Windows Docker pipe');
  return (args, extra) => invoke(['--host', endpoint, ...args], extra);
}

const kinds = [
  ['container', manifest.container, ['ps', '-a'], '{{.Names}}'],
  ['volume', manifest.volume, ['volume', 'ls'], '{{.Name}}'],
  ['network', manifest.network, ['network', 'ls'], '{{.Name}}'],
];

export function portOccupied(output) {
  return lines(output).some(line => {
    const [protocol, address, peer] = line.trim().split(/\s+/);
    return protocol === 'TCP' && address?.endsWith(':' + manifest.port) && /^(0\.0\.0\.0|\[::\]):0$/.test(peer ?? '');
  });
}

function preflight(run) {
  for (const [kind, name, args, format] of kinds) {
    requireIdentity(!lines(run([...args, '--format', format])).includes(name), 'existing ' + kind);
    requireIdentity(!run([...args, '--filter', 'label=' + projectLabel + '=' + manifest.project, '--format', format]),
      'existing rehearsal project resources');
  }
  const tcp = execFileSync('netstat.exe', ['-ano', '-p', 'tcp'], { encoding: 'utf8', timeout: 15000 });
  requireIdentity(!portOccupied(tcp), 'host port is occupied');
}

export function inspectPrecreation() {
  preflight(dockerClient());
  return true;
}

function onlyInspect(run, kind, name) {
  const result = JSON.parse(run([kind, 'inspect', name]));
  requireIdentity(Array.isArray(result) && result.length === 1, 'ambiguous ' + kind);
  return result[0];
}

export function verifyDockerRecords(c, v, n, { running, expectedInstance }) {
  const instance = c.Config?.Labels?.[instanceLabel];
  requireIdentity(isId(instance) && (!expectedInstance || instance === expectedInstance), 'instance label mismatch');
  requireIdentity(isId(c.Id) && isId(n.Id) && c.Name === '/' + manifest.container && v.Name === manifest.volume &&
    n.Name === manifest.network && labelsMatch(c.Config.Labels, instance) && labelsMatch(v.Labels, instance) &&
    labelsMatch(n.Labels, instance) && c.Config.Labels['com.docker.compose.service'] === 'postgres' &&
    v.Labels['com.docker.compose.volume'] === 'rehearsal_data' && n.Labels['com.docker.compose.network'] === 'rehearsal',
    'Docker names or project labels mismatch');
  const host = c.HostConfig;
  requireIdentity(c.Config.Image === image && !host.Privileged && !host.PublishAllPorts && !host.VolumesFrom?.length &&
    host.NetworkMode === manifest.network && n.Driver === 'bridge' && n.Scope === 'local' &&
    v.Driver === 'local' && v.Scope === 'local' && fields(v.Options, []) && Number.isFinite(Date.parse(v.CreatedAt)) &&
    fields(c.Config.Volumes, [dataPath]) && c.Mounts?.length === 1 &&
    c.Mounts[0].Type === 'volume' && c.Mounts[0].Name === v.Name && c.Mounts[0].RW === true &&
    !!v.Mountpoint && c.Mounts[0].Source === v.Mountpoint && c.Mounts[0].Destination === dataPath,
    'unexpected image, mounts or network configuration');
  function checkBinding(bindings) {
    const entries = bindings?.['5432/tcp'];
    requireIdentity(fields(bindings, ['5432/tcp']) && entries?.length === 1 &&
      entries[0].HostIp === '127.0.0.1' && entries[0].HostPort === String(manifest.port), 'port binding mismatch');
  }
  checkBinding(host.PortBindings);
  if (running) {
    requireIdentity(c.State?.Running === true && fields(c.NetworkSettings?.Networks, [manifest.network]) &&
      c.NetworkSettings.Networks[manifest.network].NetworkID === n.Id && fields(n.Containers, [c.Id]),
      'unexpected running container or network attachment');
    checkBinding(c.NetworkSettings.Ports);
  } else {
    requireIdentity(c.State?.Status === 'created' && fields(n.Containers, []), 'container or network already in use');
  }
  return instance;
}

function checkUsers(run, volume, containerId) {
  const ids = lines(run(['ps', '-a', '--no-trunc', '--filter', 'volume=' + volume, '--format', '{{.ID}}']));
  requireIdentity(ids.length === (containerId ? 1 : 0) && (!containerId || ids[0] === containerId),
    'unexpected volume attachment');
}

function inspectDocker(run, running, expectedInstance) {
  const [c, v, n] = kinds.map(([kind, name]) => onlyInspect(run, kind, name));
  const instance = verifyDockerRecords(c, v, n, { running, expectedInstance });
  for (const [index, [, name, args, format]] of kinds.entries()) {
    const entries = lines(run([...args, '--filter', 'label=' + projectLabel + '=' + manifest.project, '--format', format]));
    requireIdentity(entries.length === 1 && entries[0] === name, 'unexpected rehearsal project resource');
  }
  checkUsers(run, v.Name, c.Id);
  return { container: c.Id, network: n.Id, volume: v.Name, instance, volumeCreated: v.CreatedAt };
}

function sql(run, id, statement) {
  return run(['exec', id, 'env', '-i', 'PATH=/usr/local/bin:/usr/bin:/bin', 'psql',
    '-XAtw', '-v', 'ON_ERROR_STOP=1', '-h', '/var/run/postgresql', '-p', '5432',
    '-U', username, '-d', manifest.database, '-c', statement]);
}

export function verifyDatabaseRecord(output, instance) {
  const [database, role, address, port, comment, systemId, ...extras] = output.split('|');
  requireIdentity(isId(instance) && database === manifest.database && role === username &&
    address === '' && port === '' && /^\d+$/.test(systemId ?? '') &&
    comment === 'phase-6c-01a-disposable:' + instance + ':' + systemId && extras.length === 0, 'PostgreSQL identity mismatch');
  return systemId;
}

const databaseQuery = `SELECT current_database(), current_user, host(inet_server_addr()), inet_server_port(),
  shobj_description(oid, 'pg_database'), (SELECT system_identifier FROM pg_control_system())
  FROM pg_database WHERE datname = current_database()`;

function inspectLive(run) {
  const target = inspectDocker(run, true);
  verifyDatabaseRecord(sql(run, target.container, databaseQuery), target.instance);
  return target;
}

export function inspectExisting() {
  return inspectLive(dockerClient());
}

const composeArgs = ['compose', '--project-name', manifest.project, '--project-directory', directory,
  '--file', join(directory, 'compose.yml')];

function checkConfig(config, instance, password) {
  requireIdentity(config.name === manifest.project && fields(config.services, ['postgres']) &&
    fields(config.networks, ['rehearsal']) && fields(config.volumes, ['rehearsal_data']), 'unexpected Compose topology');
  const service = config.services.postgres;
  const volume = config.volumes.rehearsal_data;
  const network = config.networks.rehearsal;
  const declaredLabels = labels => labels?.[instanceLabel] === instance &&
    labels?.['portfolio.rehearsal'] === manifest.label && labels?.['portfolio.disposable'] === 'true';
  const serviceKeys = ['container_name', 'environment', 'healthcheck', 'image', 'labels', 'networks', 'ports', 'volumes'];
  requireIdentity(fields(Object.fromEntries(Object.entries(service).filter(([key, value]) =>
    !(['command', 'entrypoint'].includes(key) && value === null))), serviceKeys) &&
    service.container_name === manifest.container && service.image === image &&
    fields(service.environment, ['POSTGRES_DB', 'POSTGRES_USER', 'POSTGRES_PASSWORD']) &&
    service.environment.POSTGRES_DB === manifest.database && service.environment.POSTGRES_USER === username &&
    service.environment.POSTGRES_PASSWORD === password && fields(service.networks, ['rehearsal']) &&
    service.volumes?.length === 1 && service.volumes[0].type === 'volume' &&
    service.volumes[0].source === 'rehearsal_data' && service.volumes[0].target === dataPath &&
    !service.volumes[0].read_only && fields(service.volumes[0].volume, []) &&
    service.ports?.length === 1 && service.ports[0].host_ip === '127.0.0.1' &&
    service.ports[0].target === 5432 && String(service.ports[0].published) === String(manifest.port) &&
    service.ports[0].protocol === 'tcp' && fields(volume, ['name','labels']) && volume.name === manifest.volume &&
    fields(Object.fromEntries(Object.entries(network).filter(([key, value]) => key !== 'ipam' || !fields(value, []))),
      ['name','labels']) && network.name === manifest.network &&
    JSON.stringify(service.healthcheck?.test) === JSON.stringify(['CMD', 'pg_isready', '-h', '127.0.0.1', '-U', username, '-d', manifest.database]) &&
    [service, volume, network].every(resource => declaredLabels(resource.labels)), 'unexpected Compose configuration');
}

async function start(run) {
  const instance = randomBytes(32).toString('hex');
  const password = randomBytes(32).toString('hex');
  const env = { REHEARSAL_INSTANCE: instance, REHEARSAL_POSTGRES_PASSWORD: password };
  checkConfig(JSON.parse(run([...composeArgs, 'config', '--format', 'json'], env)), instance, password);
  run(['image', 'inspect', image, '--format', '{{.Id}}']);
  preflight(run);
  run([...composeArgs, 'create', '--no-recreate', '--pull', 'never'], env);
  const target = inspectDocker(run, false, instance);
  run(['container', 'start', target.container]);
  for (let attempt = 0; attempt < 45; attempt++) {
    const container = onlyInspect(run, 'container', target.container);
    if (container.State?.Health?.Status === 'healthy') break;
    requireIdentity(container.State?.Running && attempt < 44, 'PostgreSQL did not become ready');
    await delay(1000);
  }
  const live = inspectDocker(run, true, instance);
  requireIdentity(live.container === target.container && live.network === target.network &&
    live.volumeCreated === target.volumeCreated, 'resource replaced during startup');
  // Take a PostgreSQL advisory transaction lock and refuse any non-pristine database.
  // Only this startup path knows the nonce used to create the previously absent volume.
  sql(run, live.container, `BEGIN;
    SELECT pg_advisory_xact_lock(600101);
    DO $init$
    DECLARE system_id text := (SELECT system_identifier::text FROM pg_control_system());
    BEGIN
      IF current_database() <> '${manifest.database}' OR current_user <> '${username}' OR inet_server_addr() IS NOT NULL
        OR EXISTS (SELECT FROM pg_database WHERE datname NOT IN ('postgres','template0','template1','${manifest.database}'))
        OR EXISTS (SELECT FROM pg_namespace WHERE nspname NOT IN ('public','information_schema') AND nspname NOT LIKE 'pg_%')
        OR EXISTS (SELECT FROM pg_class WHERE relnamespace = 'public'::regnamespace)
        OR EXISTS (SELECT FROM pg_database WHERE datname=current_database() AND shobj_description(oid,'pg_database') IS NOT NULL)
      THEN RAISE EXCEPTION 'Database is not fresh'; END IF;
      EXECUTE format('COMMENT ON DATABASE %I IS %L', current_database(),
        'phase-6c-01a-disposable:${instance}:' || system_id);
    END $init$;
    COMMIT;`);
  return inspectLive(run);
}

function cleanup(run) {
  const target = inspectLive(run);
  run(['container', 'stop', target.container]);
  run(['container', 'rm', target.container]);
  const network = onlyInspect(run, 'network', target.network);
  requireIdentity(network.Id === target.network && network.Name === manifest.network &&
    labelsMatch(network.Labels, target.instance) && fields(network.Containers, []), 'network changed before removal');
  run(['network', 'rm', target.network]);
  const volume = onlyInspect(run, 'volume', target.volume);
  // Named volumes have no Docker ID. Recheck the creation nonce, timestamp and attachment immediately before removal.
  requireIdentity(volume.Name === manifest.volume && volume.CreatedAt === target.volumeCreated &&
    labelsMatch(volume.Labels, target.instance), 'volume changed before removal');
  checkUsers(run, volume.Name);
  run(['volume', 'rm', volume.Name]);
}

async function main() {
  const [action, ...extra] = process.argv.slice(2);
  requireIdentity(!extra.length && ['preflight','start','verify','cleanup'].includes(action), 'expected preflight, start, verify or cleanup');
  const run = dockerClient();
  if (action === 'preflight') return preflight(run);
  if (action === 'verify') return inspectLive(run);
  // Serialize local lifecycle commands. A failed or interrupted lifecycle never triggers an unverified cleanup.
  const lock = join(directory, 'rehearsal.tmp');
  const handle = openSync(lock, 'wx');
  try {
    if (action === 'start') await start(run);
    else cleanup(run);
  } finally {
    closeSync(handle);
    unlinkSync(lock);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then(() => console.log('Rehearsal ' + process.argv[2] + ' passed')).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
