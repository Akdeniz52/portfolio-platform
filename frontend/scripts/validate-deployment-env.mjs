// Vercel build preflight only. Does not load local .env files or contact any server.
import { pathToFileURL } from 'node:url';

export function validateDeploymentEnvironment(env) {
  if (!['unknown','vercel'].includes(env.ADMIN_CLIENT_INGRESS ?? 'unknown') ||
      env.ADMIN_CLIENT_INGRESS === 'vercel' && (env.VERCEL !== '1' || env.VERCEL_ENV !== 'production'))
    throw new Error('Client ingress must be unknown or verified Vercel production');
  for (const key of ['SITE_URL', 'ADMIN_APP_ORIGIN', 'API_INTERNAL_BASE_URL', 'NEXT_PUBLIC_API_BASE_URL']) {
    let url;
    try { url = new URL(env[key]); } catch { throw new Error(`${key} must be a configured HTTPS origin`); }
    if (url.origin !== env[key] || url.protocol !== 'https:' || url.username || url.password ||
        url.hostname === 'localhost' || url.hostname.endsWith('.localhost') ||
        url.hostname === '[::1]' || /^127\./.test(url.hostname) ||
        /YOUR-|REPLACE/i.test(url.hostname))
      throw new Error(`${key} must be a non-placeholder public HTTPS origin without a path`);
  }
  if (env.SITE_URL !== env.ADMIN_APP_ORIGIN)
    throw new Error('SITE_URL and ADMIN_APP_ORIGIN must match the stable production origin');
  if (env.API_INTERNAL_BASE_URL !== env.NEXT_PUBLIC_API_BASE_URL)
    throw new Error('Both API origins must target the same Render service');
  if (!env.ADMIN_GATEWAY_KEY || env.ADMIN_GATEWAY_KEY.length < 64 || env.ADMIN_GATEWAY_KEY.trim() !== env.ADMIN_GATEWAY_KEY)
    throw new Error('ADMIN_GATEWAY_KEY must contain at least 64 characters without surrounding whitespace');
  const turnstileKey = env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  if (!turnstileKey || turnstileKey.trim() !== turnstileKey || turnstileKey.length < 16 ||
      /^[123]x0{18,40}[A-Z]{2}$/.test(turnstileKey) || /YOUR-|REPLACE/i.test(turnstileKey))
    throw new Error('NEXT_PUBLIC_TURNSTILE_SITE_KEY must be a real non-placeholder Cloudflare Turnstile site key');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    validateDeploymentEnvironment(process.env);
    console.log('Production frontend environment valid (values redacted).');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
