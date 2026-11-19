// Disposable rehearsal transport, not a hosting dependency.
import assert from 'node:assert/strict';
import { createServer } from 'node:https';
import { request } from 'node:http';
import { isIPv4 } from 'node:net';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { createHmac } from 'node:crypto';

export const endpoints = Object.freeze({
  frontend: { host:'portfolio.example.invalid:55443', port:55443, upstreamPort:3000 },
  api: { host:'api.example.invalid:55444', port:55444, upstreamPort:8080 },
});

export function validateProxyConfig(config) {
  assert.deepEqual(Object.keys(config).sort(), ['api','frontend']);
  for (const value of Object.values(config)) {
    assert.ok(isIPv4(value) && (value.startsWith('10.') || value.startsWith('192.168.') ||
      value.startsWith('172.') && Number(value.split('.')[1]) >= 16 && Number(value.split('.')[1]) <= 31),
    'Expected independently verified private Docker IP');
  }
  assert.notEqual(config.api, config.frontend);
}

export function upstreamHeaders(headers, host, remoteAddress, identityKey) {
  const nominated = (headers.connection ?? '').toLowerCase().split(',').map(v => v.trim());
  const clean = Object.fromEntries(Object.entries(headers).filter(([name]) =>
    !/^(?:host|forwarded|x-forwarded-.*|x-original-.*|x-real-ip|x-vercel-.*|x-portfolio-rehearsal-.*|connection|keep-alive|proxy-.*|te|trailer|transfer-encoding|upgrade)$/i.test(name) &&
    !nominated.includes(name.toLowerCase())));
  const ip=remoteAddress.replace(/^::ffff:/,'');
  return {...clean, host, 'x-forwarded-host':host, 'x-forwarded-proto':'https',
    'x-forwarded-for':ip, ...(identityKey && {'x-portfolio-rehearsal-identity':
      createHmac('sha256',identityKey).update('portfolio:rehearsal-ingress:v1\0'+ip).digest('hex')}), connection:'close'};
}

export function createProxyServers(config, tls, report = () => {}, identityKey) {
  validateProxyConfig(config);
  return Object.entries(endpoints).map(([role, endpoint]) => {
    const server = createServer({...tls,minVersion:'TLSv1.2'}, (req, res) => {
      if (req.headers.host !== endpoint.host) { res.writeHead(421); res.end(); return; }
      if (!req.url.startsWith('/') || req.url.startsWith('//') || req.method === 'CONNECT') {
        res.writeHead(400); res.end(); return;
      }
      const headers = upstreamHeaders(req.headers, endpoint.host, req.socket.remoteAddress, role==='frontend'?identityKey:undefined);
      // Only forwarding metadata is reported, never cookies, body or authentication values.
      report({role, host:headers.host, scheme:headers['x-forwarded-proto']});
      const upstream = request({host:config[role],port:endpoint.upstreamPort,path:req.url,method:req.method,headers,timeout:45000}, response => {
        res.writeHead(response.statusCode, response.headers);
        response.pipe(res);
      });
      upstream.on('timeout', () => upstream.destroy());
      upstream.on('error', () => { if (!res.headersSent) res.writeHead(502); res.end(); });
      req.on('aborted', () => upstream.destroy());
      req.pipe(upstream);
    });
    server.on('connect', (_req, socket) => socket.end('HTTP/1.1 405 Method Not Allowed\r\nConnection: close\r\n\r\n'));
    server.requestTimeout = 60000;
    server.headersTimeout = 10000;
    return {server,port:endpoint.port};
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = JSON.parse(readFileSync('/tmp/proxy-config.json','utf8'));
  const servers = createProxyServers(config, {key:readFileSync('/tmp/server.key'),cert:readFileSync('/tmp/server.crt')},
    record => console.log(JSON.stringify(record)),process.env.REHEARSAL_IDENTITY_KEY);
  for (const {server,port} of servers) server.listen(port,'0.0.0.0');
  process.on('SIGTERM', () => { for (const {server} of servers) server.close(); });
}
