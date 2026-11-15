# Database workflow

EF Core 10.0.12 and Npgsql EF provider 10.0.3 target PostgreSQL 17 locally. `20261013162248_InitialPortfolio` creates twelve application tables plus EF's migration history. `20261101183223_AddAdministratorIdentity` adds Identity and session tables. Both migrations were confirmed applied in the active Docker database during Phase 5A; no schema change was made.

## Local initialization

From the repository root in PowerShell:

```powershell
./scripts/Initialize-LocalEnvironment.ps1
./scripts/Start-LocalPostgres.ps1
./scripts/Invoke-LocalDatabase.ps1 -Action Migrate
./scripts/Invoke-LocalDatabase.ps1 -Action Seed
./scripts/Invoke-LocalDatabase.ps1 -Action Status
```

The helpers read ignored `.env`, set a local Npgsql connection string, restore locked dependencies and the pinned EF tool, then execute the requested operation. API startup never migrates or seeds. `Migrate` only applies pending migrations; `Seed` inserts initial records after schema creation. `Status` lists migration state. `Script` writes an idempotent SQL script to ignored `.local/migrations.sql` for review.

The seed source is the owner's supplied project specification, not independent employment/education verification. It includes one profile, three experiences, one education, five skill categories, 28 skills, two project categories, three projects (two published, one draft), 17 project technologies and two social links. No sample contact messages, fake project images, CV files, repository links or demo URLs are created. SiteSetting and ProjectImage tables are intentionally empty.

Fixed seed identifiers support repeatable insertion. Existing values are preserved even when changed by the owner; missing baseline rows are inserted again. Deletes are therefore not preserved if the seed command is manually rerun. Run it for initial setup/recovery, not on each request or deployment. Transactions and an advisory lock serialize concurrent seed commands. Conflicting unique values fail instead of overwriting content.

Education dates supplied only as years use January 1 internally and `datePrecision: "year"`. Experience months use day 1 and `datePrecision: "month"`. These dates must not be displayed as verified exact days. The university role has a null end date and `IsCurrent=false` because current employment is unverified. GPA 3.54 comes from the owner and remains editable for review.

## Direct EF commands

With a .NET 10 SDK installed, set `ConnectionStrings__DefaultConnection` in your shell using a local Npgsql key/value connection string, then:

```powershell
cd backend
dotnet tool restore --configfile NuGet.Config
dotnet ef migrations list --project src/Portfolio.Infrastructure --startup-project src/Portfolio.Api
dotnet ef database update --project src/Portfolio.Infrastructure --startup-project src/Portfolio.Api
dotnet run --project src/Portfolio.Api --no-launch-profile -- --seed
dotnet ef migrations has-pending-model-changes --project src/Portfolio.Infrastructure --startup-project src/Portfolio.Api
```

To generate a future approved schema change, use `dotnet ef migrations add <Name> --project src/Portfolio.Infrastructure --startup-project src/Portfolio.Api --output-dir Persistence/Migrations`, review Up/Down and the snapshot, test on disposable PostgreSQL, then explicitly apply. Never edit an already applied migration to change a deployed schema.

## Docker local workflow

The development backend image includes the pinned EF tool. See README for the sequence: start PostgreSQL, build images, explicitly run migration and seed through `docker compose run --rm api ...`, then start the application services. No schema-changing work was added to container startup. Docker execution is verified in Phase 3.

### This workspace: Docker is now authoritative

On 15 October 2026 the existing native database was backed up to ignored `.local/backups/pre-phase3-native.dump` (32,233 bytes). The archive was restored with `--single-transaction --exit-on-error` into a freshly created Docker database only after checking that it had zero public tables. All 13 table counts and content fingerprints matched, including drafts, contact messages and migration history. `scripts/database-fingerprint.sql` normalizes timestamps to UTC before comparing Windows and Linux PostgreSQL results.

The authoritative development data is now in **`abdullah-portfolio_postgres_data`**. Use `docker compose up -d postgres`. `.local/postgres` is an offline pre-transfer snapshot, not an alternative active database. `.local/database-runtime` records this selection; the native start helper refuses to reopen the stale cluster when this marker says `docker`. A future switch requires a fresh backup and a reviewed, non-destructive restore to a new destination. Do not just remove the marker and restart the stale database.

Both the original Phase 2 backup (`pre-phase2-20261015-100911.dump`) and the Phase 3 backup remain intact. No volume was deleted and no development database was reset. Normal image rebuilds/container recreation preserve the named volume. Never run `docker compose down -v` as part of ordinary setup or troubleshooting.

## Backups and rollback

The 16–17 October 2026 targeted privacy update backed up the active Docker database to ignored `.local/backups/pre-privacy-20261016.dump` before changing one existing profile email value to an empty string. The archive catalog was checked. No schema/migration history changed; the legacy non-null column remains for compatibility and the seed now leaves it empty. It is not an administrator identity field. Contact messages and sender email addresses were retained. A clearly labelled local browser verification added one message. The old native cluster and older backups may still contain the previous private profile value: they are private rollback material, never public assets, and must not be restored into a public-serving instance without reapplying the privacy update.

Before changing a database containing valuable data, use PostgreSQL `pg_dump -Fc` to a private backup location; supply credentials through an environment variable or secure password prompt, never command-line literals. Verify backups with `pg_restore --list` and, for valuable data, a restore rehearsal into a separate database.

Rolling back this initial migration to `0` drops the application tables and their data. This was tested only on disposable test databases. For future data-bearing changes, prefer a forward corrective migration, take a backup and review generated SQL before any rollback. Production migration and hosting procedures remain Phase 6 and must be initiated manually by the owner.

## Tests

```powershell
# Requires the verified PostgreSQL-only rehearsal to be running:
$env:REHEARSAL_PROJECT = 'portfolio-6c-rehearsal'
./scripts/Test-Backend.ps1
```

The helper verifies the [isolated rehearsal](../deploy/rehearsal/README.md) and supplies the connection to the test process. Fixtures create unique `portfolio_tests_<guid>` databases, migrate, reset and seed only those databases, and delete only databases they successfully created. Results are written to ignored `.local/test-results/phase6c-backend.trx`.

Constraints verified include unique project slugs, child foreign keys, category delete restrictions, child cascades, GPA range, employment date consistency and UTC audit timestamp behavior. Migration reapplication, rollback/reapply and seed edit preservation are tested independently of public endpoint tests.
# Phase 4 additive migration and preservation

`20261101183223_AddAdministratorIdentity` adds AspNetUsers, AspNetRoles,
AspNetUserRoles, AspNetUserClaims, AspNetRoleClaims, AspNetUserLogins,
AspNetUserTokens and AdminSessions. Existing public/private content tables remain.
UpdatedAt is an optimistic concurrency token; writes normalize to PostgreSQL's
microsecond precision. Explicit migration execution remains separate from startup.

The pre-migration dump and final-verification dump are retained in ignored
`.local/backups/`. All twelve original content/private table fingerprints matched
after migration. Verification temporarily edits approved public profile titles and
restores their values; UpdatedAt legitimately advances. Historical contact messages
are never used for destructive tests. Final results are in PHASE_4_VERIFICATION.md.
