import test from 'node:test';
import assert from 'node:assert/strict';
import { assertEmpty, assertRestoreIdentity } from './database-recovery.mjs';
const expected = { instance:'a'.repeat(64), container:'b'.repeat(64), marker:'phase6c02-restore:'+'a'.repeat(64)+':123:nonce' };
const valid = { database:'portfolio_6c_restore', container:expected.container, marker:expected.marker };
test('verified restore identity accepted',()=>assert.doesNotThrow(()=>assertRestoreIdentity(valid,expected)));
for (const [name, value] of [['missing marker',{...valid,marker:undefined}],['incorrect marker',{...valid,marker:'other'}],['development target',{...valid,database:'portfolio'}],['wrong container',{...valid,container:'other'}]]) {
 test(name+' refused',()=>assert.throws(()=>assertRestoreIdentity(value,expected)));
}
test('caller cannot omit trusted identity',()=>assert.throws(()=>assertRestoreIdentity(valid,undefined)));
test('empty initialization accepted',()=>assert.doesNotThrow(()=>assertEmpty('0')));
test('nonempty initialization rejected',()=>assert.throws(()=>assertEmpty('1')));

test('schema comparison normalizes only the known PostgreSQL array cast rewrite', async () => {
  const { canonicalSchema } = await import('./database-recovery.mjs');
  const entry = definition => JSON.stringify({ constraints:[{tablename:'Education',conname:'CK_Education_DatePrecision',definition}] });
  const original = "(ARRAY['year'::character varying, 'month'::character varying, 'day'::character varying])::text[]";
  const restored = "ARRAY[('year'::character varying)::text, ('month'::character varying)::text, ('day'::character varying)::text]";
  assert.deepEqual(canonicalSchema(entry(original)),canonicalSchema(entry(restored)));
  assert.notDeepEqual(canonicalSchema(entry(original)),canonicalSchema(entry(restored.replace('year','wrong'))));
});

test('recovery command rejects missing, development and bypass selectors before Docker', async () => {
  const { spawnSync } = await import('node:child_process');
  for (const [project,args] of [['',['database-recovery']],['abdullah-portfolio',['database-recovery']],['portfolio-6c-rehearsal',['database-recovery','--skip-guard']]]) {
    const result = spawnSync(process.execPath,['deploy/rehearsal/guard.mjs',...args],{encoding:'utf8',env:{...process.env,REHEARSAL_PROJECT:project,REHEARSAL_DOCKER:'must-not-execute'}});
    assert.equal(result.status,1);
    assert.match(result.stderr,/explicitly|unknown rehearsal command/);
  }
});
