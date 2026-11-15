import { readFile } from 'node:fs/promises';
import { openTestStack } from '../deploy/rehearsal/guard.mjs';

export function testHttp(mode) {
  const stack = openTestStack(mode);
  return {
    ...stack,
    fetch(address, options = {}) {
      const url = new URL(address);
      if (url.username || url.password || ![stack.api, stack.frontend].includes(url.origin)) {
        throw new Error('HTTP target is outside the verified rehearsal');
      }
      const method = (options.method ?? 'GET').toUpperCase();
      if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) stack.recheck();
      return globalThis.fetch(url, { signal: AbortSignal.timeout(30000), ...options, redirect: 'manual' });
    },
  };
}

export async function rehearsalAdmin() {
  const fixture = JSON.parse((await readFile(new URL('../.local/phase6c-admin.json', import.meta.url), 'utf8')).replace(/^\uFEFF/, ''));
  if (!/^phase4-[a-f0-9]{32}@example\.invalid$/.test(fixture.email) ||
      typeof fixture.password !== 'string' || !fixture.password) throw new Error('Expected disposable rehearsal credentials');
  return { email: fixture.email, password: fixture.password };
}
