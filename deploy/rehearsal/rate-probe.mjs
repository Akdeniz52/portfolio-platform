// Test-only transport. Targets come from the live HTTPS harness, never a CLI URL.
import assert from 'node:assert/strict';
import { endpoints } from './https-proxy.mjs';

export function validateRateProbe({ mode, role = 'api', client = '127.0.0.2', path, headers = {}, body }) {
  assert.ok(['tls', 'trusted-http', 'untrusted-http'].includes(mode));
  assert.ok(['api', 'frontend'].includes(role));
  assert.ok(mode === 'tls' || role === 'api');
  assert.match(client, /^127\.0\.0\.(?:[2-9]|[1-9][0-9]|1[0-9]{2}|2[0-4][0-9])$/);
  assert.ok(['/api/contact', '/api/admin/session'].includes(path));
  assert.equal(typeof body, 'string');
  assert.ok(Buffer.byteLength(body) <= 4096);
  for (const name of Object.keys(headers)) assert.ok(!/^(host|connection|content-length|transfer-encoding)$/i.test(name));
}

export function createRateProbe({ run, verify, proxy, front, backend, ca }) {
  return options => {
    validateRateProbe(options);
    const { mode, role = 'api', client = '127.0.0.2', path, headers = {}, body } = options;
    verify(); // Reinspect actual peers AND connected disposable database before every POST.
    const tls = mode === 'tls';
    const peer = mode === 'untrusted-http' ? front : proxy;
    const config = { tls, host: tls ? '127.0.0.1' : backend.ip,
      port: tls ? endpoints[role].port : 8080, servername: endpoints[role].host.split(':')[0],
      localAddress: tls ? client : undefined, ca: ca.toString(), path, body,
      headers: { ...headers, host: tls ? endpoints[role].host : backend.name + ':8080',
        'content-type': 'application/json', 'content-length': String(Buffer.byteLength(body)) } };
    // Sensitive values travel on stdin, not process arguments or shell interpolation.
    const script = `const c=JSON.parse(require('fs').readFileSync(0,'utf8'));
      const req=require(c.tls?'https':'http').request({...c,method:'POST',agent:false,timeout:45000},res=>{
        const authorized=c.tls?res.socket.authorized:null;let text='';res.setEncoding('utf8');
        res.on('data',x=>text+=x);res.on('end',()=>process.stdout.write(JSON.stringify({status:res.statusCode,headers:res.headers,text,authorized})));
      });req.on('timeout',()=>req.destroy());req.on('error',()=>{console.error('Isolated rate probe failed');process.exitCode=1});req.end(c.body);`;
    const response = JSON.parse(run(['exec', '-i', peer.id, 'node', '-e', script], {}, JSON.stringify(config)));
    if (tls) assert.equal(response.authorized, true, 'Local HTTPS certificate verification required');
    return response;
  };
}
