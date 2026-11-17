import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';

const projectId = '22222222-3333-4444-8555-666666666666';
const messageId = '11111111-1111-4111-8111-111111111111';
const resources = ['projects','experiences','education','skills','skill-categories','project-categories','social-links'];
export const endpoints = [
  ...resources.flatMap(resource => [
    ['GET',resource], ['GET',resource+'/'+projectId], ['POST',resource],
    ['PUT',resource+'/'+projectId], ['DELETE',resource+'/'+projectId+'?version=2026-01-01T00:00:00Z'],
  ]),
  ['GET','dashboard'], ['GET','profile'], ['PUT','profile'],
  ['GET','contact-messages'], ['GET','contact-messages/'+messageId],
  ['PATCH','contact-messages/'+messageId], ['DELETE','contact-messages/'+messageId],
  ['GET','settings'], ['PUT','settings'], ['GET','session'],
];

export async function auditAuthorization({ https, site, query, secrets, safe, gateway, verify,
  userId, email, password, token, tokenHash, mutationHeaders }) {
  let requests = 0;
  const invalid = randomBytes(32).toString('hex');
  const changed = (token[0] === 'A' ? 'B' : 'A') + token.slice(1);
  secrets.push(invalid, changed);
  const sessionFilter = `WHERE "UserId"='${userId}' AND "TokenHash"='${tokenHash}'`;
  const role = query(`SELECT "RoleId" FROM "AspNetUserRoles" WHERE "UserId"='${userId}';`);
  assert.ok(/^[a-f0-9-]{36}$/i.test(role));
  const tables = ['Projects','ProjectCategories','Experiences','Education','Skills','SkillCategories','Profiles','SocialLinks','ContactMessages'];
  // Include settings using the actual public-table catalog, including its mapping name.
  const catalog = query("SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename;").split('\n');
  for (const name of catalog) if (!tables.includes(name) && !name.startsWith('AspNet') && !['AdminSessions','__EFMigrationsHistory'].includes(name)) tables.push(name);
  assert.ok(tables.every(name => /^[A-Za-z]+$/.test(name)));
  const fingerprint = () => query(tables.map(name => `SELECT md5(coalesce(string_agg(row_to_json(t)::text,'' ORDER BY row_to_json(t)::text),'')) FROM "${name}" t;`).join('\n'));
  const initial = fingerprint();
  async function send(role, method, path, headers, expected, body = '{}') {
    if (method !== 'GET') verify();
    const response = await https(role, '/api/admin/'+path, {
      method, headers: { ...headers, ...(method !== 'GET' && {'content-length':String(Buffer.byteLength(body))}) },
      ...(method !== 'GET' && {body}),
    });
    assert.equal(response.status, expected, role+' '+method+' '+path);
    assert.equal(response.authorized, true);
    assert.equal(response.headers['x-content-type-options'],'nosniff');
    assert.match(response.headers['cache-control'],/no-store/);
    safe(response.text);
    requests++;
    return response;
  }
  const authHeaders = (role, value) => role === 'api' ? {authorization:'Bearer '+value} : {cookie:'__Host-portfolio-admin='+value};
  try {
    for (const state of ['anonymous','invalid','manipulated','gateway-only','non-admin','expired']) {
      if (state === 'non-admin') query(`DELETE FROM "AspNetUserRoles" WHERE "UserId"='${userId}' AND "RoleId"='${role}';`);
      if (state === 'expired') query(`UPDATE "AdminSessions" SET "ExpiresAt"=now()-interval '1 minute' ${sessionFilter};`);
      try {
        for (const surface of ['api','frontend']) {
          const selected = state === 'invalid' ? invalid : state === 'manipulated' ? changed : token;
          const headers = { ...mutationHeaders,
            ...(!['anonymous','gateway-only'].includes(state) && authHeaders(surface, selected)),
            ...(state === 'gateway-only' && {'x-admin-gateway':gateway}),
          };
          for (const [method,path] of endpoints) await send(surface, method, path, headers, state === 'non-admin' ? 403 : 401);
          if (surface === 'frontend') await send(surface,'POST','refresh',headers,state === 'non-admin' ? 403 : 401);
          // Logout may always clear the BFF's local cookie after CSRF validation.
          // The API still requires an authenticated administrator to delete a row.
          await send(surface,'DELETE','session',headers,surface === 'frontend' ? 200 : state === 'non-admin' ? 403 : 401);
        }
        assert.equal(fingerprint(), initial, 'Unauthorized matrix changed protected content');
        console.log('PASS audit endpoint matrix '+state);
        if (state === 'non-admin') {
          await send('frontend','POST','session',mutationHeaders,401,JSON.stringify({email,password}));
        }
      } finally {
        if (state === 'non-admin') query(`INSERT INTO "AspNetUserRoles" ("UserId","RoleId") VALUES ('${userId}','${role}');`);
        if (state === 'expired') query(`UPDATE "AdminSessions" SET "ExpiresAt"="CreatedAt"+interval '8 hours' ${sessionFilter};`);
      }
    }
    // Gateway controls credential exchange. Content endpoints require the user's bearer.
    for (const headers of [{}, {'x-admin-gateway':'invalid'}, {'x-admin-gateway':gateway}]) {
      await send('api','GET','dashboard',{...headers,...authHeaders('api',token)},200);
    }
    for (const headers of [{}, {'x-admin-gateway':'invalid'}]) {
      await send('api','POST','session',{...mutationHeaders,...headers,...authHeaders('api',token)},403,JSON.stringify({email,password}));
    }
    console.log('PASS audit gateway and session responsibilities');
    const variants = [
      ['missing request header', h => delete h['x-admin-request']],
      ['invalid request header', h => h['x-admin-request']='0'],
      ['missing origin', h => delete h.origin],
      ['cross origin', h => h.origin='https://evil.example.invalid'],
      ['null origin', h => h.origin='null'],
      ['origin suffix', h => h.origin=site+'.evil.example.invalid'],
      ['origin slash', h => h.origin=site+'/'],
      ['cross-site metadata', h => h['sec-fetch-site']='cross-site'],
      ['same-site metadata', h => h['sec-fetch-site']='same-site'],
      ['wrong content type', h => h['content-type']='text/plain'],
      ['forged forwarding', h => { h.origin='https://evil.example.invalid'; h['x-forwarded-host']=new URL(site).host; h['x-forwarded-proto']='https'; h.forwarded='host='+new URL(site).host+';proto=https'; }],
    ];
    const mutations = [['DELETE','session'],['PUT','projects/'+projectId],['PATCH','contact-messages/'+messageId],['PUT','settings'],['POST','refresh']];
    for (const [label,alter] of variants) {
      const headers = {...mutationHeaders,...authHeaders('frontend',token)};
      alter(headers);
      for (const [method,path] of mutations) await send('frontend',method,path,headers,403);
      console.log('PASS audit CSRF '+label);
    }
    assert.equal(fingerprint(),initial,'Rejected CSRF requests mutated content');
    for (const fetchSite of ['same-origin','none',null]) {
      const headers={...mutationHeaders,...authHeaders('frontend',token)};
      if (fetchSite === null) delete headers['sec-fetch-site']; else headers['sec-fetch-site']=fetchSite;
      await send('frontend','POST','refresh',headers,200);
    }
    for (const surface of ['api','frontend']) {
      const response=await send(surface,'GET','contact-messages/'+messageId,authHeaders(surface,token),200);
      assert.ok(JSON.parse(response.text));
      await send(surface,'GET','projects/'+projectId,authHeaders(surface,token),200);
    }
    query(`UPDATE "Projects" SET "IsPublished"=false WHERE "Id"='${projectId}';`);
    try {
      await send('frontend','POST','refresh',{...mutationHeaders,...authHeaders('frontend',token)},200);
      for (const lang of ['en','tr']) {
        for (const [surface,path,status] of [
          ['api','/api/projects/rehearsal-project?lang='+lang,404],
          ['api','/api/projects?lang='+lang,200],
          ['frontend','/'+lang+'/projects/rehearsal-project',404],
          ['frontend','/'+lang+'/projects',200],
        ]) {
          const result=await https(surface,path);
          assert.equal(result.status,status);
          assert.ok(!result.text.includes('Synthetic Rehearsal Project'),'Unpublished title exposed');
          safe(result.text);
          requests++;
        }
      }
    } finally {
      query(`UPDATE "Projects" SET "IsPublished"=true WHERE "Id"='${projectId}';`);
      await send('frontend','POST','refresh',{...mutationHeaders,...authHeaders('frontend',token)},200);
    }
    assert.equal(fingerprint(),initial,'Audit fixture cleanup changed protected content');
    console.log(requests+'/'+requests+' real HTTPS authorization/CSRF assertions passed');
  } finally {
    // Role/expiry/project changes have local finally blocks. Parent authentication
    // harness revokes the original session and deletes the exact fixture user.
    assert.equal(fingerprint(),initial,'Protected content differs at audit exit');
  }
}
