# Phase 6C-02 verification

Executed locally on 15 November 2026 from c379ba8 plus the preserved working tree.
Only rehearsal tooling and this report belong to the phase commit.

## Executed checks

- Release API build passed with zero warnings/errors. Pinned EF 10.0.12 reported
  no pending model changes. Idempotent SQL was generated with --no-transactions,
  reviewed and applied under an explicit transaction with stop-on-error.
- Actual history contains 20261013162248_InitialPortfolio and
  20261101183223_AddAdministratorIdentity. The live schema has 21 public tables,
  49 indexes and 41 constraints. Table/index/constraint names match generated SQL.
- The second application preserved both migration history and full catalog schema.
- The migration role created the schema. Runtime INSERT/SELECT/UPDATE/DELETE passed.
  CREATE TABLE, ALTER TABLE, migration-history SELECT, marker modification,
  cluster-control access and connection to postgres were rejected. Runtime role
  has no superuser, CREATEDB or CREATEROLE attributes.
- Custom-format pg_dump catalog was readable. pg_restore restored into a separately
  initialized portfolio_6c_restore database in the isolated rehearsal container.
  Its independent database marker was verified before and after restore.
  Columns, indexes, constraints, migration history and synthetic ContactMessages
  records match. No administrator or session records exist in the restore.
- Recovery harness passed 25/25 checks. These include one simulated unverified
  restore-identity rejection. Nonempty initialization rejection used the actual
  migrated database table count and refused reinitialization before writing.
- Guard regression tests passed 52/52. These cover mocked missing/incorrect marker,
  Docker project/label/connection mismatches, wrong restore target and CLI bypass
  attempts. They are distinct from actual resource tests.
- Existing backend suite passed 134/134, zero failed/skipped, using its own randomly
  named disposable databases on the verified rehearsal server. No test databases
  remained afterward. The suite included the existing uncommitted Mersin test edit.

## Findings resolved during execution

The first recovery run found pg_control_system executable by the runtime role.
The disposable database setup now revokes its PUBLIC execute privilege. The next
run passed that denial test. Runtime cannot change the database comment; comments
are publicly readable PostgreSQL metadata and the nonsecret marker is protected
for integrity rather than confidentiality.

A second run reached restore and found PostgreSQL rewriting one equivalent array
cast in CK_Education_DatePrecision. Comparison now normalizes only that precise
rewrite. Both databases also evaluated year/month/day as allowed and invalid as
rejected. A regression test ensures a changed value still fails comparison.
The final fresh run passed all checks. Each failed attempt was removed using
verified cleanup before retrying.

## Preservation and cleanup

Development PostgreSQL was read only for before/after table counts and content
fingerprints. All public tables, including Identity, contact messages, sessions
and migration history, matched exactly. Development container IDs and states
matched. Existing abdullah-portfolio_postgres_data remained.

Rehearsal identity was revalidated before cleanup. Its container, network and
volume were removed. Final preflight passed with the rehearsal port available.
The temporary archive existed only in the disposable container and was removed
with it. Original backups were untouched. SQL, logs and hashes are ignored local
artifacts under .local, with no credentials printed or committed.

## Reproduction and limits

Use the Phase 6C-02 section of deploy/rehearsal/README.md. The SQL hash enforced by
the harness is d0057505388c5d7c7afb1b92bafc319a65ce51b75d1cb7b0a6b6a6db29538c13.
Changing migrations requires a new reviewed artifact and hash. The restore test
uses another database in the same isolated cluster. Ownership and ACLs are excluded
from the archive and require deliberate reapplication for deployment. PostgreSQL
custom archives support the documented manual Neon workflow, while Neon TLS,
provider role restrictions, retention and cross-server compatibility remain
owner-run checks. No cloud resources, production migrations, deployment or push
were performed. Phase 6C-03 has not started.
