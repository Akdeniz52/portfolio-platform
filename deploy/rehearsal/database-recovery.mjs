import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { manifest } from './guard.mjs';

export function assertEmpty(count) { assert.equal(count, '0', 'First initialization requires an empty database'); }
export function assertRestoreIdentity(actual, expected) {
  assert.ok(expected && /^[a-f0-9]{64}$/.test(expected.instance), 'Trusted restore instance required');
  assert.equal(actual.database, 'portfolio_6c_restore');
  assert.equal(actual.container, expected.container);
  assert.equal(actual.marker, expected.marker);
  assert.ok(expected.marker.startsWith('phase6c02-restore:' + expected.instance + ':'), 'Restore marker required');
}
export function canonicalSchema(text) {
  const schema = JSON.parse(text);
  for (const constraint of schema.constraints) {
    if (constraint.tablename === 'Education' && constraint.conname === 'CK_Education_DatePrecision') {
      constraint.definition = constraint.definition.replace(
        "(ARRAY['year'::character varying, 'month'::character varying, 'day'::character varying])::text[]",
        "ARRAY[('year'::character varying)::text, ('month'::character varying)::text, ('day'::character varying)::text]");
    }
  }
  return schema;
}
export async function rehearseDatabase(run, inspect) {
  const file = readFileSync(new URL('../../.local/phase6c02-migrations.sql', import.meta.url));
  const sqlHash = 'd0057505388c5d7c7afb1b92bafc319a65ce51b75d1cb7b0a6b6a6db29538c13';
  assert.equal(createHash('sha256').update(file).digest('hex'), sqlHash, 'SQL must match reviewed artifact');
  const migrationSql = file.toString('utf8').replace(/^\uFEFF/, '');
  const initial = inspect();
  const results = [];
  function check(label, operation) { operation(); results.push(label); console.log('PASS ' + label); }
  function verify() {
    const now = inspect();
    for (const key of ['container', 'network', 'instance']) assert.equal(now[key], initial[key]);
    return now;
  }
  function raw(database, statement, role = 'rehearsal_user') {
    return run(['exec','-i',initial.container,'env','-i','PATH=/usr/local/bin:/usr/bin:/bin','psql',
      '-XAtw','-v','ON_ERROR_STOP=1','-h','/var/run/postgresql','-U',role,'-d',database], {}, statement);
  }
  function query(statement, role) { verify(); return raw(manifest.database, statement, role); }
  const tableCount = "SELECT count(*) FROM pg_tables WHERE schemaname='public';";
  check('fresh source database', () => assertEmpty(query(tableCount)));
  const runtimePassword = randomBytes(32).toString('hex');
  query(`CREATE ROLE rehearsal_migrator LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD '${randomBytes(32).toString('hex')}';
    CREATE ROLE rehearsal_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD '${runtimePassword}';
    REVOKE ALL ON DATABASE ${manifest.database} FROM PUBLIC;
    REVOKE CONNECT ON DATABASE postgres, template1 FROM PUBLIC;
    GRANT CONNECT ON DATABASE ${manifest.database} TO rehearsal_migrator, rehearsal_runtime;
    REVOKE ALL ON SCHEMA public FROM PUBLIC;
    GRANT USAGE,CREATE ON SCHEMA public TO rehearsal_migrator;
    GRANT USAGE ON SCHEMA public TO rehearsal_runtime;
    REVOKE EXECUTE ON FUNCTION pg_catalog.pg_control_system() FROM PUBLIC;`);
  const historySql = 'SELECT "MigrationId" FROM "__EFMigrationsHistory" ORDER BY "MigrationId";';
  const history = '20261013162248_InitialPortfolio\n20261101183223_AddAdministratorIdentity';
  const apply = () => query('BEGIN;\n' + migrationSql + '\nCOMMIT;', 'rehearsal_migrator');
  apply();
  check('migration history', () => assert.equal(query(historySql), history));
  const schemaQuery = `SELECT json_build_object(
    'columns',(SELECT json_agg(t ORDER BY table_name,ordinal_position) FROM
      (SELECT table_name,column_name,ordinal_position,data_type,udt_name,is_nullable,column_default,character_maximum_length,numeric_precision,numeric_scale
       FROM information_schema.columns WHERE table_schema='public') t),
    'indexes',(SELECT json_agg(t ORDER BY tablename,indexname) FROM
      (SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname='public') t),
    'constraints',(SELECT json_agg(t ORDER BY tablename,conname) FROM
      (SELECT c.relname AS tablename,conname,contype,pg_get_constraintdef(k.oid) AS definition
       FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace
       WHERE n.nspname='public') t))::text;`;
  const schema = query(schemaQuery);
  const summary = JSON.parse(schema);
  check('migration tables indexes and constraints', () => {
    const tables = [...migrationSql.matchAll(/CREATE TABLE (?:IF NOT EXISTS )?"([^"]+)"/g)].map(m => m[1]);
    assert.deepEqual([...new Set(summary.columns.map(c => c.table_name))].sort(), tables.sort());
    for (const [, name] of migrationSql.matchAll(/CREATE (?:UNIQUE )?INDEX "([^"]+)"/g)) assert.ok(summary.indexes.some(i => i.indexname === name), name);
    for (const [, name] of migrationSql.matchAll(/CONSTRAINT "([^"]+)"/g)) assert.ok(summary.constraints.some(c => c.conname === name), name);
  });
  apply();
  check('idempotent second application', () => { assert.equal(query(historySql), history); assert.equal(query(schemaQuery), schema); });
  query(`GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO rehearsal_runtime;
    GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO rehearsal_runtime;
    REVOKE ALL ON "__EFMigrationsHistory" FROM rehearsal_runtime;`);
  const id = '11111111-1111-4111-8111-111111111111';
  const insert = `INSERT INTO "ContactMessages" ("Id","Name","Email","Subject","Message","IsRead")
    VALUES ('${id}','Synthetic Tester','synthetic@example.invalid','Rehearsal only','Synthetic recovery evidence',false);`;
  query(insert, 'rehearsal_runtime');
  check('runtime read', () => assert.equal(query('SELECT count(*) FROM "ContactMessages";', 'rehearsal_runtime'), '1'));
  query(`UPDATE "ContactMessages" SET "IsRead"=true WHERE "Id"='${id}';`, 'rehearsal_runtime');
  check('runtime update', () => assert.equal(query('SELECT "IsRead" FROM "ContactMessages";','rehearsal_runtime'), 't'));
  query(`DELETE FROM "ContactMessages" WHERE "Id"='${id}';`, 'rehearsal_runtime');
  check('runtime delete', () => assert.equal(query('SELECT count(*) FROM "ContactMessages";','rehearsal_runtime'), '0'));
  query(insert, 'rehearsal_runtime');
  for (const [label, statement, database] of [
    ['runtime create table denied','CREATE TABLE forbidden(id int);'],
    ['runtime alter table denied','ALTER TABLE "ContactMessages" ADD COLUMN forbidden int;'],
    ['runtime migration history denied','SELECT * FROM "__EFMigrationsHistory";'],
    ['runtime marker modification denied',`COMMENT ON DATABASE ${manifest.database} IS 'forbidden';`],
    ['runtime cluster identity API denied','SELECT * FROM pg_control_system();'],
    ['runtime unrelated database denied','SELECT 1;','postgres'],
  ]) {
    verify();
    check(label, () => assert.throws(() => raw(database ?? manifest.database, statement, 'rehearsal_runtime'), /Docker command failed/));
  }
  check('runtime has no role elevation', () => assert.equal(query('SELECT rolsuper OR rolcreatedb OR rolcreaterole FROM pg_roles WHERE rolname=current_user;', 'rehearsal_runtime'), 'f'));
  check('nonempty initialization rejected', () => assert.throws(() => assertEmpty(query(tableCount)), /empty database/));
  const backup = '/tmp/phase6c02-synthetic.dump';
  verify();
  run(['exec',initial.container,'pg_dump','-h','/var/run/postgresql','-U','rehearsal_user','-d',manifest.database,'-Fc','--no-owner','--no-privileges','--file',backup]);
  verify();
  const catalog = run(['exec',initial.container,'pg_restore','--list',backup]);
  check('backup catalog readable', () => assert.ok(catalog.includes('TABLE DATA public ContactMessages')));
  const restoreDatabase = 'portfolio_6c_restore';
  check('restore name unused', () => assert.equal(query(`SELECT count(*) FROM pg_database WHERE datname='${restoreDatabase}';`), '0'));
  query(`CREATE DATABASE ${restoreDatabase} TEMPLATE template0;`);
  verify();
  assertEmpty(raw(restoreDatabase,tableCount));
  const systemId = query('SELECT system_identifier FROM pg_control_system();');
  const restoreMarker = 'phase6c02-restore:' + initial.instance + ':' + systemId + ':' + randomBytes(32).toString('hex');
  const expected = { ...initial, marker:restoreMarker };
  raw(restoreDatabase,`REVOKE ALL ON DATABASE ${restoreDatabase} FROM PUBLIC; COMMENT ON DATABASE ${restoreDatabase} IS '${restoreMarker}';`);
  function verifyRestore() {
    const current = verify();
    const values = JSON.parse(raw(restoreDatabase,`SELECT json_build_object('database',current_database(),'marker',shobj_description(oid,'pg_database')) FROM pg_database WHERE datname=current_database();`));
    assertRestoreIdentity({ ...values, container:current.container },expected);
  }
  check('restore target positively identified', verifyRestore);
  check('unverified restore rejected', () => assert.throws(() => assertRestoreIdentity({},expected)));
  verifyRestore();
  run(['exec',initial.container,'pg_restore','-h','/var/run/postgresql','-U','rehearsal_user','-d',restoreDatabase,'--no-owner','--no-privileges','--exit-on-error','--single-transaction',backup]);
  verifyRestore();
  check('restored schema matches', () => assert.deepEqual(canonicalSchema(raw(restoreDatabase,schemaQuery)),canonicalSchema(schema)));
  for (const database of [manifest.database, restoreDatabase]) {
    verifyRestore();
    check('date precision CHECK semantics '+database, () => {
      const statement = `DO $check$ DECLARE expression text; result boolean; value text;
        BEGIN SELECT pg_get_expr(conbin,conrelid) INTO expression FROM pg_constraint WHERE conname='CK_Education_DatePrecision';
          FOREACH value IN ARRAY ARRAY['year','month','day','invalid'] LOOP
            EXECUTE 'SELECT ' || replace(expression,'"DatePrecision"',quote_literal(value)) INTO result;
            IF result IS DISTINCT FROM (value <> 'invalid') THEN RAISE EXCEPTION 'Invalid CHECK semantics'; END IF;
          END LOOP;
        END $check$;`;
      raw(database,statement);
    });
  }
  check('restored migration history matches', () => assert.equal(raw(restoreDatabase,historySql),history));
  const dataQuery = 'SELECT row_to_json(t)::text FROM "ContactMessages" t ORDER BY "Id";';
  check('synthetic records match', () => assert.equal(raw(restoreDatabase,dataQuery),query(dataQuery)));
  check('no administrators or sessions restored', () => assert.equal(raw(restoreDatabase,'SELECT (SELECT count(*) FROM "AspNetUsers")+(SELECT count(*) FROM "AdminSessions");'), '0'));
  writeFileSync(new URL('../../.local/phase6c02-results.json',import.meta.url),JSON.stringify({tests:results.length,results,history:history.split('\n'),tables:new Set(summary.columns.map(c=>c.table_name)).size,indexes:summary.indexes.length,constraints:summary.constraints.length,sqlSha256:sqlHash},null,2));
  console.log(results.length + '/' + results.length + ' database recovery checks passed');
  return runtimePassword;
}
