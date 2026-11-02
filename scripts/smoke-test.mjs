import assert from 'node:assert/strict';
import { test } from 'node:test';

const api = process.env.TEST_API_URL ?? 'http://localhost:5080';
const frontend = process.env.TEST_FRONTEND_URL ?? 'http://localhost:3000';
const databaseReady = process.env.EXPECT_DATABASE_DOWN !== '1';
const request = (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(15000) });

test('API liveness is independent of PostgreSQL', async () => {
  const response = await request(`${api}/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'healthy' });
});

test('database readiness reports the actual connection state', async () => {
  const response = await request(`${api}/health/ready`);
  assert.equal(response.status, databaseReady ? 200 : 503);
  assert.deepEqual(await response.json(), { status: databaseReady ? 'ready' : 'unavailable' });
  assert.match(response.headers.get('cache-control'), /no-store/);
});

test('CORS allows configured origin and rejects an unknown origin', async () => {
  const allowed = await request(`${api}/health`, { headers: { Origin: frontend } });
  assert.equal(allowed.headers.get('access-control-allow-origin'), frontend);
  const denied = await request(`${api}/health`, { headers: { Origin: 'https://untrusted.invalid' } });
  assert.equal(denied.headers.get('access-control-allow-origin'), null);
  assert.equal(allowed.headers.get('access-control-allow-credentials'), null);
});

test('development OpenAPI describes the real liveness endpoint', async () => {
  const response = await request(`${api}/openapi/v1.json`);
  assert.equal(response.status, 200);
  assert.ok((await response.json()).paths['/health']);
});

test('Next.js renders the diagnostic page', async () => {
  const response = await request(`${frontend}/diagnostics`);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /Project foundation/);
});

test('frontend server can query API and report real database readiness', async () => {
  const response = await request(`${frontend}/api/connectivity`);
  assert.equal(response.status, databaseReady ? 200 : 503);
  assert.deepEqual(await response.json(), { api: true, database: databaseReady });
  assert.match(response.headers.get('cache-control'), /no-store/);
});
