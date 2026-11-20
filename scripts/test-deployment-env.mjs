import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateDeploymentEnvironment as validate } from '../frontend/scripts/validate-deployment-env.mjs';
const good = {
  SITE_URL: 'https://portfolio.example.invalid', ADMIN_APP_ORIGIN: 'https://portfolio.example.invalid',
  API_INTERNAL_BASE_URL: 'https://api.example.invalid', NEXT_PUBLIC_API_BASE_URL: 'https://api.example.invalid',
  ADMIN_GATEWAY_KEY: 'a'.repeat(64),
};
test('server-only build preflight accepts complete configuration without network access', () => validate(good));
for (const key of Object.keys(good)) test(`missing ${key} fails without disclosing values`, () => {
  assert.throws(() => validate({ ...good, [key]: '' }), error => !error.message.includes(good.ADMIN_GATEWAY_KEY));
});
for (const value of ['http://example.invalid', 'https://localhost', 'https://127.0.0.1', 'https://[::1]', 'https://foo.localhost', 'https://user:private@example.invalid', 'https://example.invalid/path', 'https://YOUR-API.onrender.com'])
  test(`reject unsafe origin ${value.replace('user:private@', '')}`, () => assert.throws(() => validate({ ...good, API_INTERNAL_BASE_URL: value })));
test('canonical/admin origin mismatch fails', () => assert.throws(() => validate({ ...good, ADMIN_APP_ORIGIN: 'https://preview.example.invalid' })));
test('server/browser API mismatch fails', () => assert.throws(() => validate({ ...good, NEXT_PUBLIC_API_BASE_URL: 'https://other.example.invalid' })));
test('short gateway secret fails', () => assert.throws(() => validate({ ...good, ADMIN_GATEWAY_KEY: 'short' })));
test('whitespace-padded gateway fails preflight just as it does at runtime', () => {
  for (const key of [' '+good.ADMIN_GATEWAY_KEY, good.ADMIN_GATEWAY_KEY+' ', '\t'+good.ADMIN_GATEWAY_KEY+'\n'])
    assert.throws(() => validate({ ...good, ADMIN_GATEWAY_KEY: key }));
});
test('explicit Vercel ingress requires actual production platform context',()=>{
  assert.throws(()=>validate({...good,ADMIN_CLIENT_INGRESS:'vercel'}));
  assert.throws(()=>validate({...good,ADMIN_CLIENT_INGRESS:'vercel',VERCEL:'1',VERCEL_ENV:'preview'}));
  validate({...good,ADMIN_CLIENT_INGRESS:'vercel',VERCEL:'1',VERCEL_ENV:'production'});
  assert.throws(()=>validate({...good,ADMIN_CLIENT_INGRESS:'rehearsal'}));
  assert.throws(()=>validate({...good,ADMIN_CLIENT_INGRESS:'trust-all'}));
});
