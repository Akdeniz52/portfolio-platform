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

import { execFileSync, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { closeSync, existsSync, openSync, readFileSync, unlinkSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const directory = dirname(fileURLToPath(import.meta.url));

function dockerClient() {
  const executable = process.env.REHEARSAL_DOCKER || 'docker';
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    !/^(COMPOSE_|DOCKER_HOST$|DOCKER_CONTEXT$|REHEARSAL_)/i.test(key)));
  env.COMPOSE_DISABLE_ENV_FILE = '1';
  function invoke(args, extra = {}, input, expectedExit = false) {
    const command = args[0] === '--host' ? args.slice(2) : args;
    try {
      if (command[0] === 'logs') {
        const result = spawnSync(executable, args, { env, encoding: 'utf8', timeout: 30000, maxBuffer: 16 * 1024 * 1024 });
        if (result.status !== 0) throw new Error('Unable to read container logs');
        return result.stdout + result.stderr;
      }
      return execFileSync(executable, args, {
        env: { ...env, ...extra }, encoding: 'utf8', input,
        stdio: [input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'], timeout: 30000,
      }).trim();
    } catch (error) {
      if (expectedExit && typeof error.status === 'number' && error.status !== 0) return '';
      // Docker config and inspect may contain credentials.
      throw new Error('Docker command failed: ' + command.slice(0, 2).join(' '));
    }
  }
  const context = invoke(['context', 'show']);
  const endpoint = invoke(['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}', context]);
  requireIdentity(process.platform === 'win32' &&
    /^npipe:\/\/\/\/\.\/pipe\/(dockerDesktopLinuxEngine|docker_engine)$/.test(endpoint), 'expected a local Windows Docker pipe');
  return (args, extra, input, expectedExit) => invoke(['--host', endpoint, ...args], extra, input, expectedExit);
}

const kinds = [
  ['container', manifest.container, ['ps', '-a'], '{{.Names}}'],
  ['volume', manifest.volume, ['volume', 'ls'], '{{.Name}}'],
  ['network', manifest.network, ['network', 'ls'], '{{.Name}}'],
];

export function portOccupied(output, port = manifest.port) {
  return portListeners(output, port).length > 0;
}

export function portListeners(output, port) {
  return lines(output).map(line => line.trim().split(/\s+/)).filter(([protocol, address, peer]) =>
    protocol === 'TCP' && address?.endsWith(':' + port) && /^(0\.0\.0\.0|\[::\]):0$/.test(peer ?? ''));
}

const tcpSnapshot = () => execFileSync('netstat.exe', ['-ano', '-p', 'tcp'], { encoding: 'utf8', timeout: 15000 });

function preflight(run) {
  for (const [kind, name, args, format] of kinds) {
    requireIdentity(!lines(run([...args, '--format', format])).includes(name), 'existing ' + kind);
    requireIdentity(!run([...args, '--filter', 'label=' + projectLabel + '=' + manifest.project, '--format', format]),
      'existing rehearsal project resources');
  }
  requireIdentity(!portOccupied(tcpSnapshot()), 'host port is occupied');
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

export function verifyDockerRecords(c, v, n, { running, expectedInstance, testPeers = [], paused = false }) {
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
      c.NetworkSettings.Networks[manifest.network].NetworkID === n.Id && fields(n.Containers, [c.Id, ...testPeers]),
      'unexpected running container or network attachment');
    requireIdentity(Boolean(c.State.Paused) === paused, 'unexpected pause state');
    // Docker Desktop can hide active mappings while paused. HostConfig remains bound to loopback.
    if (!paused || !fields(c.NetworkSettings.Ports, [])) checkBinding(c.NetworkSettings.Ports);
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

function inspectDocker(run, running, expectedInstance, testContainers = [], paused = false) {
  const [c, v, n] = kinds.map(([kind, name]) => onlyInspect(run, kind, name));
  const instance = verifyDockerRecords(c, v, n, { running, expectedInstance, paused,
    testPeers: testContainers.filter(peer => peer.State.Running).map(peer => peer.Id) });
  for (const [index, [, name, args, format]] of kinds.entries()) {
    const entries = lines(run([...args, '--filter', 'label=' + projectLabel + '=' + manifest.project, '--format', format]));
    const expected = index === 0 ? [name, ...testContainers.map(peer => peer.Name.slice(1))] : [name];
    requireIdentity(entries.length === expected.length && expected.every(item => entries.includes(item)), 'unexpected rehearsal project resource');
  }
  checkUsers(run, v.Name, c.Id);
  return { container: c.Id, network: n.Id, volume: v.Name, instance, volumeCreated: v.CreatedAt };
}

function sql(run, id, statement, useStdin = false) {
  return run(['exec', ...(useStdin ? ['-i'] : []), id, 'env', '-i', 'PATH=/usr/local/bin:/usr/bin:/bin', 'psql',
    '-XAtw', '-v', 'ON_ERROR_STOP=1', '-h', '/var/run/postgresql', '-p', '5432',
    '-U', username, '-d', manifest.database, ...(!useStdin ? ['-c', statement] : [])],
  {}, useStdin ? statement : undefined);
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

function inspectLive(run, testContainers) {
  const target = inspectDocker(run, true, undefined, testContainers);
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
  requireIdentity(!extra.length && ['preflight','start','verify','cleanup','backend-tests','image-tests','cleanup-admin','database-recovery','frontend-tests','https-tests','https-auth-tests','https-audit-tests','https-lifecycle-tests','https-rate-tests','https-bff-rate-tests','https-rate-review-tests','https-cache-cold-tests','https-cache-warm-tests','https-cache-publication-tests','https-cache-secure-tests'].includes(action), 'unknown rehearsal command');
  if (['backend-tests', 'image-tests', 'cleanup-admin','database-recovery','frontend-tests','https-tests','https-auth-tests','https-audit-tests','https-lifecycle-tests','https-rate-tests','https-bff-rate-tests','https-rate-review-tests','https-cache-cold-tests','https-cache-warm-tests','https-cache-publication-tests','https-cache-secure-tests'].includes(action)) requireTestProject();
  const run = dockerClient();
  if (action === 'preflight') return preflight(run);
  if (action === 'verify') return inspectLive(run);
  // Serialize local lifecycle commands. A failed or interrupted lifecycle never triggers an unverified cleanup.
  const lock = join(directory, 'rehearsal.tmp');
  const handle = openSync(lock, 'wx');
  try {
    if (action === 'start') await start(run);
    else if (action === 'cleanup') cleanup(run);
    else if (action === 'backend-tests') runBackendTests(run);
    else if (action === 'cleanup-admin') await cleanupTestAdmin(run);
    else if (action === 'database-recovery') {
      const { rehearseDatabase } = await import('./database-recovery.mjs');
      await rehearseDatabase(run, () => inspectLive(run));
    }
    else if (['https-tests','https-auth-tests','https-audit-tests','https-lifecycle-tests','https-rate-tests','https-bff-rate-tests','https-rate-review-tests','https-cache-cold-tests','https-cache-warm-tests','https-cache-publication-tests','https-cache-secure-tests'].includes(action)) {
      const { rehearseHttps } = await import('./https-rehearsal.mjs');
      const authenticate = (await import('./https-auth.mjs')).rehearseAuthentication;
      const audit = action === 'https-audit-tests' ? (await import('./https-audit.mjs')).auditAuthorization :
        action === 'https-lifecycle-tests' ? (await import('./https-lifecycle.mjs')).rehearseLifecycle :
        action === 'https-rate-tests' ? (await import('./https-rate.mjs')).auditRateLimits :
        ['https-cache-warm-tests','https-cache-publication-tests','https-cache-secure-tests'].includes(action) ? (await import('./https-cache-investigation.mjs')).auditCachePublication :
        action === 'https-rate-review-tests' ? (await import('./https-rate-review.mjs')).auditRateReview :
        action === 'https-bff-rate-tests' ? (await import('./https-bff-rate.mjs')).auditBffRate : undefined;
      const auth = ['https-tests','https-cache-cold-tests'].includes(action) ? undefined : context => authenticate({ ...context, audit });
      await rehearseHttps(run, (peers, paused = false) => paused ? inspectDocker(run, true, undefined, peers, true) : inspectLive(run, peers), (id, statement) => sql(run, id, statement, Boolean(auth)), auth, action === 'https-cache-cold-tests' ? 'cold' : action === 'https-cache-warm-tests' ? 'warm' : action === 'https-cache-publication-tests' ? 'publication' : action === 'https-cache-secure-tests' ? 'secure' : undefined);
    }
    else if (action === 'frontend-tests') {
      const { rehearseFrontend } = await import('./frontend-rehearsal.mjs');
      await rehearseFrontend((key, online) => runImageTests(run, { key, online }));
    } else await runImageTests(run);
  } finally {
    closeSync(handle);
    unlinkSync(lock);
  }
}

const testServices = Object.freeze({
  api: { name: manifest.project + '-api', image: 'portfolio-api:phase6c', port: 55080, internal: 8080,
    command: ['dotnet', 'Portfolio.Api.dll'] },
  frontend: { name: manifest.project + '-frontend', image: 'portfolio-frontend:phase6c', port: 55300, internal: 3000,
    command: ['node', 'node_modules/next/dist/bin/next', 'start', '--hostname', '0.0.0.0', '--port', '3000'] },
});
const originFor = service => 'http://127.0.0.1:' + service.port;

export function requireTestProject(project = process.env.REHEARSAL_PROJECT) {
  requireIdentity(project === manifest.project, 'set REHEARSAL_PROJECT explicitly to ' + manifest.project);
}

function containerEnv(container) {
  const entries = (container.Config?.Env ?? []).map(value => {
    const separator = value.indexOf('=');
    requireIdentity(separator > 0, 'malformed container environment');
    return [value.slice(0, separator), value.slice(separator + 1)];
  });
  const unique = new Set(entries.map(([key]) => key.toLowerCase()));
  requireIdentity(unique.size === entries.length, 'ambiguous container environment');
  return Object.fromEntries(entries);
}

export function verifyTestService(container, role, database, imageId, allowStopped = false) {
  const service = testServices[role];
  const host = container.HostConfig;
  const portKey = service.internal + '/tcp';
  function checkPorts(ports) {
    const bindings = ports?.[portKey];
    requireIdentity(fields(ports, [portKey]) && bindings?.length === 1 && bindings[0].HostIp === '127.0.0.1' &&
      bindings[0].HostPort === String(service.port), 'unexpected ' + role + ' port binding');
  }
  requireIdentity(isId(container.Id) && container.Name === '/' + service.name &&
    labelsMatch(container.Config?.Labels, database.instance) &&
    container.Config.Labels['com.docker.compose.service'] === role &&
    /^sha256:[a-f0-9]{64}$/.test(imageId) && container.Image === imageId && container.Config.Image === service.image &&
    JSON.stringify([container.Path, ...container.Args]) === JSON.stringify(service.command), 'unexpected ' + role + ' identity');
  requireIdentity(host.NetworkMode === manifest.network && !host.Privileged && !host.PublishAllPorts &&
    !host.VolumesFrom?.length && Array.isArray(container.Mounts) && !container.Mounts.length &&
    host.RestartPolicy?.Name === 'no', 'unexpected ' + role + ' isolation');
  checkPorts(host.PortBindings);
  requireIdentity(container.State?.Running || (allowStopped && container.State?.Status === 'exited'), 'unexpected ' + role + ' state');
  if (container.State.Running) {
    checkPorts(container.NetworkSettings?.Ports);
    const networks = container.NetworkSettings?.Networks;
    requireIdentity(fields(networks, [manifest.network]) && networks[manifest.network].NetworkID === database.network,
      'unexpected ' + role + ' network');
  }
  const env = containerEnv(container);
  if (role === 'api') {
    const prefix = 'Host=' + manifest.container + ';Port=5432;Database=' + manifest.database + ';';
    const connection = env.ConnectionStrings__DefaultConnection ?? '';
    const overrides = Object.keys(env).filter(key =>
      /^(?:(?:ASPNETCORE_|DOTNET_)?ConnectionStrings[:_]|PG|CUSTOMCONNSTR_|POSTGRESQLCONNSTR_)/i.test(key));
    requireIdentity(overrides.length === 1 && overrides[0] === 'ConnectionStrings__DefaultConnection' &&
      connection.startsWith(prefix) && /^Username=[a-z_][a-z0-9_]*;Password=[a-f0-9]{64}$/.test(connection.slice(prefix.length)) &&
      env.PORT === '8080' && env.ASPNETCORE_ENVIRONMENT === 'Production' && !env.DOTNET_ENVIRONMENT,
      'API database connection does not point to isolated PostgreSQL');
  } else {
    requireIdentity(env.API_INTERNAL_BASE_URL === 'http://' + testServices.api.name + ':8080' &&
      [originFor(service), 'https://portfolio.example.invalid'].includes(env.ADMIN_APP_ORIGIN) &&
      env.NEXT_PUBLIC_API_BASE_URL === originFor(testServices.api) &&
      !env.NODE_OPTIONS, 'frontend does not point to the verified API');
  }
}

function inspectTestStack(run, mode) {
  const roles = ['api', 'frontend'];
  const containers = roles.map(role => onlyInspect(run, 'container', testServices[role].name));
  const target = inspectLive(run, containers);
  const db = onlyInspect(run, 'container', target.container);
  for (const [index, role] of roles.entries()) {
    const service = testServices[role];
    const imageId = run(['image', 'inspect', service.image, '--format', '{{.Id}}']);
    verifyTestService(containers[index], role, target, imageId, role === 'api' && mode === 'outage');
  }
  // Docker DNS must map the exact names used by the checked connection settings.
  const dns = [db, ...containers];
  for (const [index, container] of dns.entries()) {
    const name = container.Name.slice(1);
    if (!container.State.Running) continue;
    const endpoint = container.NetworkSettings.Networks[manifest.network];
    requireIdentity(endpoint.DNSNames?.includes(name) && dns.every((other, otherIndex) => index === otherIndex ||
      !other.NetworkSettings?.Networks?.[manifest.network]?.DNSNames?.includes(name)), 'ambiguous rehearsal DNS name');
  }
  return { target, containers };
}

function sameStack(before, after) {
  requireIdentity(before.target.instance === after.target.instance &&
    before.target.container === after.target.container && before.target.network === after.target.network &&
    before.containers.length === after.containers.length &&
    before.containers.every((c, index) => c.Id === after.containers[index].Id), 'rehearsal resources changed');
}

export function openTestStack(mode = 'http') {
  requireTestProject();
  requireIdentity(['http', 'outage'].includes(mode), 'unknown test mode');
  const run = dockerClient();
  const initial = inspectTestStack(run, mode);
  function recheck() {
    const current = inspectTestStack(run, mode);
    sameStack(initial, current);
    return current;
  }
  return Object.freeze({
    api: originFor(testServices.api),
    frontend: originFor(testServices.frontend),
    adminOrigin: initial.containers[1] ? containerEnv(initial.containers[1]).ADMIN_APP_ORIGIN : undefined,
    recheck() { recheck(); },
    ...(mode === 'http' ? {
      faultFrontendEnv() {
        const [, frontend] = recheck().containers;
        const env = containerEnv(frontend);
        requireIdentity((env.ADMIN_GATEWAY_KEY?.length ?? 0) >= 64, 'missing rehearsal gateway key');
        return {
          ADMIN_GATEWAY_KEY: env.ADMIN_GATEWAY_KEY,
          API_INTERNAL_BASE_URL: originFor(testServices.api),
          NEXT_PUBLIC_API_BASE_URL: originFor(testServices.api),
        };
      },
    } : {}),
    ...(mode === 'outage' ? {
      stopApi() {
        const [api] = recheck().containers;
        requireIdentity(api.State.Running === true, 'API is not running');
        run(['container', 'stop', api.Id]);
      },
      startApi() {
        requireIdentity(!portOccupied(tcpSnapshot(), testServices.api.port), 'rehearsal API port is occupied');
        const [api] = recheck().containers;
        requireIdentity(api.State.Status === 'exited', 'API is not stopped');
        run(['container', 'start', api.Id]);
      },
      requireApiStopped() {
        const [api] = recheck().containers;
        requireIdentity(api.State.Status === 'exited', 'API must be stopped for outage assertions');
      },
    } : {}),
  });
}

export function requireFaultPort(pid) {
  const entries = portListeners(tcpSnapshot(), 55302);
  const valid = pid === undefined ? entries.length === 0 :
    entries.length === 1 && entries[0][1] === '127.0.0.1:55302' && Number(entries[0][4]) === pid;
  requireIdentity(valid, 'fault-injection port is occupied or not owned by the test process');
}


function runBackendTests(run) {
  const verified = inspectLive(run);
  const pg = containerEnv(onlyInspect(run, 'container', verified.container));
  requireIdentity(/^[a-f0-9]{64}$/.test(pg.POSTGRES_PASSWORD ?? ''), 'invalid rehearsal password format');
  const root = join(directory, '..', '..');
  const sdk = join(root, '.tools', 'dotnet', 'dotnet.exe');
  const env = {
    ...process.env,
    DOTNET_CLI_HOME: join(root, '.local', 'dotnet-home'),
    NUGET_PACKAGES: join(root, '.cache', 'nuget'),
    DOTNET_CLI_TELEMETRY_OPTOUT: '1',
    PORTFOLIO_REHEARSAL_INSTANCE: verified.instance,
    PORTFOLIO_TEST_POSTGRES: 'Host=127.0.0.1;Port=' + manifest.port + ';Database=' + manifest.database +
      ';Username=' + username + ';Password=' + pg.POSTGRES_PASSWORD + ';Timeout=3',
  };
  const command = existsSync(sdk) ? sdk : 'dotnet';
  if (command === sdk) env.DOTNET_ROOT = dirname(sdk);
  const sln = join(root, 'backend', 'Portfolio.slnx');
  execFileSync(command, ['restore', sln, '--locked-mode', '--configfile', join(root, 'backend', 'NuGet.Config')], { env, stdio: 'inherit' });
  const current = inspectLive(run);
  requireIdentity(current.instance === verified.instance && current.container === verified.container, 'database replaced before test');
  execFileSync(command, ['test', sln, '--configuration', 'Release', '--no-restore', '--logger',
    'trx;LogFileName=phase6c-backend.trx', '--results-directory', join(root, '.local', 'test-results')], { env, stdio: 'inherit' });
}

async function cleanupTestAdmin(run) {
  const stack = inspectTestStack(run, 'http');
  const fixtureFile = join(directory, '..', '..', '.local', 'phase6c-admin.json');
  const { email, password } = JSON.parse(readFileSync(fixtureFile, 'utf8').replace(/^\uFEFF/, ''));
  requireIdentity(/^phase4-[a-f0-9]{32}@example\.invalid$/.test(email) && typeof password === 'string' && password,
    'expected disposable rehearsal credentials');
  sameStack(stack, inspectTestStack(run, 'http'));
  // The validated address contains no SQL syntax. The transaction locks the exact fixture row before deletion.
  sql(run, stack.target.container, `BEGIN;
    DO $cleanup$ DECLARE fixture_id "AspNetUsers"."Id"%TYPE;
    BEGIN
      SELECT "Id" INTO STRICT fixture_id FROM "AspNetUsers" WHERE "Email" = '${email}' FOR UPDATE;
      DELETE FROM "AdminSessions" WHERE "UserId" = fixture_id;
      DELETE FROM "AspNetUsers" WHERE "Id" = fixture_id;
    END $cleanup$;
    COMMIT;`);
  sameStack(stack, inspectTestStack(run, 'http'));
  const response = await fetch(originFor(testServices.frontend) + '/api/admin/session', {
    method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(30000),
    headers: { Origin: containerEnv(stack.containers[1]).ADMIN_APP_ORIGIN, 'X-Admin-Request': '1', 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  requireIdentity(response.status === 401, 'removed fixture credentials should return 401');
}

async function runImageTests(run, frontend) {
  const db = inspectLive(run);
  const imageTag = testServices.api.image;
  const imageId = run(['image', 'inspect', imageTag, '--format', '{{.Id}}']);
  const { rehearseDatabase } = await import('./database-recovery.mjs');
  const password = await rehearseDatabase(run, () => inspectLive(run));
  const pg = containerEnv(onlyInspect(run, 'container', db.container));
  const profileEmail = 'synthetic-private@example.invalid';
  inspectLive(run);
  sql(run, db.container, `INSERT INTO "Profiles" ("Id","FullName","TitleEn","TitleTr","BioEn","BioTr","Email","IsPublished","SortOrder")
    VALUES ('00000000-0000-0000-0000-000000000001','Synthetic Profile','Rehearsal EN','Rehearsal TR',
    'Synthetic English biography','Synthetic Turkish biography','${profileEmail}',true,0);`);
  const fingerprintSql = readFileSync(join(directory, '..', '..', 'scripts', 'database-fingerprint.sql'), 'utf8');
  function fingerprint() {
    const current = inspectLive(run);
    requireIdentity(current.container === db.container && current.instance === db.instance, 'database replaced during rehearsal');
    return run(['exec', '-i', current.container, 'psql', '-XAtw', '-h', '/var/run/postgresql', '-U', username,
      '-d', manifest.database, '-v', 'ON_ERROR_STOP=1'], {}, fingerprintSql);
  }
  const before = fingerprint();
  const allowedOrigin = 'https://portfolio.example.invalid';
  const config = {
    ConnectionStrings__DefaultConnection: 'Host=' + manifest.container + ';Port=5432;Database=' + manifest.database +
      ';Username=rehearsal_runtime;Password=' + password + ';Timeout=3;Command Timeout=2;Cancellation Timeout=500',
    AdminGateway__Key: frontend?.key ?? randomBytes(32).toString('hex'),
    AllowedOrigins__0: allowedOrigin,
    PORT: '8097',
  };
  let count = 0;
  function check(condition, label) {
    requireIdentity(condition, 'image test failed: ' + label);
    count++;
    console.log('PASS ' + label);
  }
  const secrets = [password, pg.POSTGRES_PASSWORD, config.AdminGateway__Key, profileEmail].filter(Boolean);
  const safeText = value => secrets.every(secret => !value.includes(secret)) &&
    !/(?:Password|Include Error Detail)\s*=|postgres(?:ql)?:\/\/[^\s]+@/i.test(value);
  const imageRecord = JSON.parse(run(['image', 'inspect', imageId]))[0];
  check(Object.keys(imageRecord.Config.ExposedPorts ?? {}).join() === '8080/tcp', 'only expected image port exposed');
  check(safeText(JSON.stringify(imageRecord.Config)) &&
    safeText(run(['image', 'history', '--no-trunc', '--format', '{{.CreatedBy}}', imageId])) &&
    !imageRecord.Config.Env.some(entry => /^(?:AdminGateway__Key|ConnectionStrings__DefaultConnection)=.+/i.test(entry)),
  'image configuration and layer commands contain no rehearsal secrets');
  console.log('Image size bytes: ' + imageRecord.Size + ' (' + imageId + ')');
  const publishedPorts = new Set();
  async function withContainer(settings, assertions, args = []) {
    const current = inspectLive(run);
    requireIdentity(current.container === db.container && current.instance === db.instance, 'database replaced before image test');
    const nonce = randomBytes(32).toString('hex');
    const label = 'portfolio.rehearsal.image-test';
    const labelArgs = ['--label', projectLabel + '=' + manifest.project, '--label', 'portfolio.rehearsal=' + manifest.label,
      '--label', 'portfolio.disposable=true', '--label', instanceLabel + '=' + db.instance, '--label', label + '=' + nonce];
    const name = manifest.project + '-image-' + nonce.slice(0, 16);
    const network = manifest.network;
    const port = settings.PORT === undefined ? 8080 : 8097;
    const id = run(['container', 'create', '--pull', 'never', '--name', name, '--network', network,
      ...labelArgs, '--read-only', '--tmpfs', '/tmp', '-p', '127.0.0.1:' + (frontend ? testServices.api.port : '') + ':' + port,
      ...Object.keys(settings).flatMap(key => ['-e', key]), ...(args.length ? ['-i'] : []), imageId, ...args], settings);
    function ownContainer() {
      requireIdentity(isId(id), 'invalid image-test container ID');
      const c = onlyInspect(run, 'container', id);
      requireIdentity(c.Id === id && c.Name === '/' + name && c.Image === imageId &&
        labelsMatch(c.Config.Labels, db.instance) && c.Config.Labels[label] === nonce &&
        c.HostConfig.NetworkMode === network && c.Mounts.every(mount => mount.Type === 'tmpfs' && mount.Destination === '/tmp'),
        'image-test container identity mismatch');
      return c;
    }
    function checkTarget() {
      const c = ownContainer();
      const live = inspectLive(run, [c]);
      requireIdentity(live.container === db.container && live.instance === db.instance, 'database replaced during image test');
      return c;
    }
    try {
      checkTarget();
      if (args.length) {
        // No interactive password can be supplied. This invocation checks pre-connection target rejection.
        run(['container', 'start', '--interactive', id], {}, 'wrong-target\n', true);
      } else run(['container', 'start', id]);
      await assertions(id, port, checkTarget, ownContainer);
    } finally {
      const c = checkTarget();
      if (c.State.Running) run(['container', 'stop', '--time', '10', id]);
      checkTarget();
      run(['container', 'rm', id]);
    }
  }

  async function http(id, port) {
    const binding = run(['container', 'port', id, port + '/tcp']);
    requireIdentity(/^127\.0\.0\.1:\d+$/.test(binding), 'image test did not get an isolated port');
    publishedPorts.add(Number(binding.split(':')[1]));
    const request = (path, headers) => fetch('http://' + binding + path, {
      headers, redirect: 'manual', signal: AbortSignal.timeout(10000),
    });
    for (let attempt = 0; attempt < 30; attempt++) {
      try { if ((await request('/health')).status === 200) return request; } catch { /* Wait for startup. */ }
      await delay(500);
    }
    throw new Error('Image did not become live');
  }

  if (frontend) {
    inspectLive(run);
    sql(run, db.container, `BEGIN;
      INSERT INTO "ProjectCategories" ("Id","Slug","NameEn","NameTr","IsPublished","SortOrder")
        VALUES ('11111111-2222-4333-8444-555555555555','rehearsal','Rehearsal','Prova',true,0);
      INSERT INTO "Projects" ("Id","Slug","Title","SummaryEn","SummaryTr","DescriptionEn","DescriptionTr","IsFeatured","CategoryId","IsPublished","SortOrder")
        VALUES ('22222222-3333-4444-8555-666666666666','rehearsal-project','Synthetic Rehearsal Project',
        'Synthetic project summary','Sentetik proje ozeti','Synthetic project description','Sentetik proje aciklamasi',
        true,'11111111-2222-4333-8444-555555555555',true,0);
      COMMIT;`);
    requireIdentity(!portOccupied(tcpSnapshot(), testServices.api.port), 'frontend rehearsal API port occupied');
    await withContainer(config, async (id, port, checkTarget) => {
      const request = await http(id, port);
      requireIdentity((await request('/health/ready')).status === 200, 'isolated API is not ready');
      checkTarget();
      await frontend.online();
    });
    requireIdentity(!portOccupied(tcpSnapshot(), testServices.api.port), 'frontend rehearsal API port still in use');
    return;
  }

  await withContainer(config, async (id, port, checkTarget, ownContainer) => {
    const started = Date.parse(checkTarget().State.StartedAt);
    const request = await http(id, port);
    console.log('Container start to first liveness response ms: ' + (Date.now() - started));
    check((await request('/health')).status === 200, 'dynamic PORT');
    const ready = await request('/health/ready');
    check(ready.status === 200 && (await ready.json()).status === 'ready' && ready.headers.get('cache-control') === 'no-store', 'restricted role database readiness');
    for (const [lang, title] of [['en', 'Rehearsal EN'], ['tr', 'Rehearsal TR']]) {
      const response = await request('/api/profile?lang=' + lang);
      const body = await response.text();
      check(response.status === 200 && JSON.parse(body).title === title && safeText(body), 'synthetic public profile and privacy ' + lang);
    }
    const admin = await request('/api/admin/dashboard');
    check(admin.status === 401 && /no-store/.test(admin.headers.get('cache-control') ?? ''), 'private API unauthorized and uncached');
    check((await request('/health')).headers.get('x-content-type-options') === 'nosniff', 'nosniff');
    check((await request('/api/profile', { Origin: allowedOrigin })).headers.get('access-control-allow-origin') === allowedOrigin, 'exact CORS');
    check(!(await request('/api/profile', { Origin: 'http://localhost:3000' })).headers.has('access-control-allow-origin'), 'development CORS denied');
    check((await request('/openapi/v1.json')).status === 404, 'development OpenAPI excluded');
    check(run(['exec', id, 'id', '-u']) !== '0', 'non-root image');
    const running = checkTarget();
    check(!running.HostConfig.Privileged && running.HostConfig.ReadonlyRootfs &&
      !running.HostConfig.CapAdd?.length && running.Mounts.every(mount => mount.Type === 'tmpfs'), 'unprivileged runtime with read-only root and no persistent mount');
    check(running.Config.Env.includes('ASPNETCORE_ENVIRONMENT=Production') &&
      /^Microsoft\.AspNetCore\.App 10\./m.test(run(['exec', id, 'dotnet', '--list-runtimes'])), '.NET 10 production environment');
    run(['exec', id, 'sh', '-c', 'test ! -d /usr/share/dotnet/sdk && test ! -f /app/appsettings.Development.json']);
    check(true, 'SDK and development settings excluded');
    checkTarget();
    check(run(['logs', id]).includes('http://0.0.0.0:8097'), 'dynamic binding listens on all container interfaces');
    console.log('CPU / memory at health probe: ' + run(['stats', '--no-stream', '--format', '{{.CPUPerc}} / {{.MemUsage}}', id]));
    // The pause preserves Docker identities and the published port. PostgreSQL cannot answer SQL while paused.
    run(['container', 'pause', db.container]);
    try {
      const live = await request('/health');
      check(live.status === 200 && (await live.json()).status === 'healthy', 'liveness during real PostgreSQL pause');
      const down = await request('/health/ready');
      const body = await down.text();
      check(down.status === 503 && JSON.parse(body).status === 'unavailable' && safeText(body), 'sanitized readiness during real PostgreSQL pause');
    } finally {
      const target = inspectDocker(run, true, db.instance, [ownContainer()], true);
      const paused = onlyInspect(run, 'container', db.container);
      requireIdentity(target.container === db.container && target.network === db.network &&
        target.volumeCreated === db.volumeCreated && paused.State.Paused, 'paused rehearsal identity changed');
      run(['container', 'unpause', db.container]);
      checkTarget();
    }
    const recovered = await request('/health/ready');
    check(recovered.status === 200 && (await recovered.json()).status === 'ready' &&
      (await request('/api/profile?lang=en')).status === 200, 'same API process recovered after PostgreSQL resumed');
    check(safeText(run(['logs', id])), 'runtime logs omit credentials and private fields');
    run(['container', 'stop', '--time', '10', id]);
    check(checkTarget().State.ExitCode === 0, 'graceful SIGTERM');
    run(['container', 'start', id]);
    const restarted = await http(id, port);
    check((await restarted('/health/ready')).status === 200 && checkTarget().State.Restarting === false, 'same API container restarted and ready');
  });
  const { PORT, ...fallback } = config;
  await withContainer(fallback, async (id, port) => check((await (await http(id, port))('/health')).status === 200, 'fallback port'));
  const unavailable = 'Host=127.0.0.1;Port=1;Database=unavailable;Username=unavailable;Timeout=1;Command Timeout=1';
  for (const [key, value, message] of [
    ['PORT', 'not-a-port', 'PORT must be an integer'],
    ['ConnectionStrings__DefaultConnection', '', 'Set ConnectionStrings__DefaultConnection'],
    ['AdminGateway__Key', '', 'Production requires AdminGateway__Key'],
    ['AllowedOrigins__0', 'http://localhost:3000', 'Production requires explicit'],
  ]) {
    await withContainer({ ...config, ConnectionStrings__DefaultConnection: unavailable, [key]: value }, async (id, _, checkTarget) => {
      for (let attempt = 0; checkTarget().State.Running && attempt < 30; attempt++) await delay(200);
      const state = checkTarget().State;
      const logs = run(['logs', id]);
      check(!state.Running && state.ExitCode !== 0 && logs.includes(message) && safeText(logs), 'reject invalid ' + key);
    });
  }
  const badDbConfig = { ...config, ConnectionStrings__DefaultConnection: unavailable };
  await withContainer(badDbConfig, async (id, port) => {
    const request = await http(id, port);
    check((await request('/health')).status === 200, 'unavailable DB does not affect liveness');
    const ready = await request('/health/ready');
    const body = await ready.text();
    check(ready.status === 503 && body.includes('unavailable') && !/Host=|Username=/.test(body), 'sanitized readiness 503');
  });
  const wrongPassword = randomBytes(32).toString('hex');
  secrets.push(wrongPassword);
  await withContainer({ ...config, ConnectionStrings__DefaultConnection: config.ConnectionStrings__DefaultConnection.replace(password, wrongPassword) }, async (id, port) => {
    const request = await http(id, port);
    const ready = await request('/health/ready');
    const body = await ready.text();
    check((await request('/health')).status === 200 && ready.status === 503 &&
      JSON.parse(body).status === 'unavailable' && safeText(body + run(['logs', id])), 'bad DB credentials keep readiness down without leakage');
  });
  await withContainer(badDbConfig, async (id, _, checkTarget) => {
    check(checkTarget().State.ExitCode !== 0 && run(['logs', id]).includes('Database confirmation did not match'),
      'wrong provisioning target rejected without reaching PostgreSQL');
  }, ['--provision-admin']);
  check(fingerprint() === before, 'no automatic migration, seeding, admin creation or data changes');
  check([...publishedPorts].every(port => !portOccupied(tcpSnapshot(), port)), 'temporary HTTP ports released');
  console.log('Production image assertions: ' + count + ' passed');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then(() => console.log('Rehearsal ' + process.argv[2] + ' passed')).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
