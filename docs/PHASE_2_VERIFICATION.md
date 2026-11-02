# Phase 2 verification — 15 October 2026

## Outcome and scope

**Phase 2 acceptance criteria are met in the native local environment.** The public backend, relational schema, explicit migrations, insert-only seed workflow, validation and tests are implemented and verified. Phase 1 connectivity behavior remains compatible. Phase 3 has not started; the frontend still displays the foundation diagnostic page. No deployment, GitHub push or external hosting resource creation occurred.

The Phase 1 report was reviewed and its six smoke tests were rerun successfully before implementation. Domain/Application were empty and the existing readiness endpoint used a real Npgsql SELECT 1. The existing health contracts and shared database pool were preserved when adding EF Core.

## Implemented

- Twelve application entities/tables, including project categories and images, English/Turkish content, UTC audit timestamps, publication/order fields, relationships, unique indexes and check constraints.
- EF Core 10.0.12 / Npgsql EF provider 10.0.3, committed InitialPortfolio migration and model snapshot; no schema changes at API startup.
- Explicit local migration, status, SQL script and seed commands. Seed inserts missing fixed-ID records, preserves existing values and serializes concurrent runs with a transaction/advisory lock.
- Seven public GET routes and POST `/api/contact`; localized DTOs, publication filtering, deterministic ordering and bounded project pagination.
- Contact validation, 32 KiB HTTP body limit, honeypot rejection, five attempts per remote IP/minute, real persistence, generic problem responses and temporary-database-failure handling.
- Development OpenAPI, explicit GET/POST CORS and no public private-data or content-write endpoints.
- Real PostgreSQL integration tests plus application validation tests. Tests create and remove only their own disposable local databases.

## Executed checks and results

| Command/check | Result |
| --- | --- |
| Phase 1 baseline `node --test scripts/smoke-test.mjs` | 6/6 passed before Phase 2 changes |
| Locked NuGet restore | Passed for all five projects |
| `dotnet build backend/Portfolio.slnx --configuration Release --no-restore` | Passed, 0 warnings / 0 errors |
| `./scripts/Test-Backend.ps1` | **51 passed, 0 failed, 0 skipped**: 17 application-validation cases and 34 PostgreSQL/API/migration cases |
| Migration generation | EF generated `20261013162248_InitialPortfolio` and its snapshot |
| Real PostgreSQL constraints | Unique slug, FK enforcement, category deletion restriction, project child cascades, GPA range, current-role/end-date consistency verified |
| Migration repeat/rollback/reapply | Passed on fixture-owned disposable databases; schema is empty of content until explicit seed |
| Seed repeat and edit preservation | Passed; repeated seed does not overwrite edited profile/project text or duplicate rows |
| Owner's local database backup | pg_dump custom-format archive created under ignored `.local/backups`; pg_restore could read its catalog |
| `Invoke-LocalDatabase.ps1 -Action Migrate` | Applied InitialPortfolio successfully to the workspace's local portfolio database |
| `Invoke-LocalDatabase.ps1 -Action Seed` | Completed successfully; no HTTP listener opened by the seed command |
| EF `migrations has-pending-model-changes` | No pending model changes |
| EF `migrations script --idempotent` | SQL script generated at ignored `.local/migrations.sql` |
| Native public HTTP GETs | Profile returned Abdullah Akdeniz; Turkish project collection returned only the two published projects |
| Native Kestrel contact rejection | 40,000-character message body returned 413; invalid email returned 400; neither was reported as saved |
| `npm run typecheck`, `npm run lint`, `npm run build` | All passed; no frontend feature changes made |
| `npm run start` + Phase 1 smoke suite | 6/6 passed using the production frontend build |
| Stop workspace PostgreSQL + smoke suite with EXPECT_DATABASE_DOWN=1 | 6/6 passed; liveness 200, readiness/frontend connectivity 503 |
| Public API while actual PostgreSQL was stopped | Both project GET and valid contact POST returned 503 |
| Restart PostgreSQL + smoke suite | 6/6 passed; public project API recovered to 200 without restarting the API |
| Disposable database cleanup | Server query found zero remaining `portfolio_tests_*` databases after the test run |

The native smoke suite was exercised in three final database states, not expanded into 18 distinct tests. The 51-test xUnit suite is separate. Its machine-readable result is ignored `.local/test-results/phase-2.trx`.

The integration tests also verified English/Turkish responses, missing links remaining null, unpublished parent/child filtering, paging bounds, missing projects, malformed JSON, contact persistence/UTC values, rate limiting despite spoofed forwarded headers, CORS preflight, hidden private routes, generic outage responses, and development-only OpenAPI.

## Reproducible failures fixed

1. EF Core.Relational resolved to a lower patch version through the provider, producing an assembly version warning. An explicit matching 10.0.12 reference removed the warning; final Release build is clean.
2. EF wrapped a transient connection failure in InvalidOperationException, causing the initial outage test to see 500 instead of 503. The exception handler now unwraps the EF wrappers; both the integration test and an actual stopped-database HTTP check passed.
3. The initial integration run could not connect after the earlier combined process session was stopped. PostgreSQL was restarted in a separate session; real database tests then executed. No mocks or skipped tests were substituted.
4. The first attempt to rerun the fixed suite was blocked by an automatic approval-review usage limit. It did not execute then. After the owner requested continuation, approval and execution succeeded on 15 October.

## Acceptance

- [x] EF entities, relationships, foreign keys, unique/index/check constraints and UTC timestamps implemented.
- [x] Migration applies, repeats, rolls back and reapplies against real disposable PostgreSQL; model matches migration.
- [x] Explicit seed creates source-based bilingual content and preserves owner edits on rerun.
- [x] Public endpoints return actual persisted content and hide unpublished content.
- [x] Contact input is validated; valid submissions persist; invalid/honeypot/limited/outage requests never receive false success.
- [x] Relevant backend tests, frontend build/type/lint and Phase 1 regressions pass.
- [x] API contract, database commands, architecture and created/modified file inventory documented.
- [x] Phase 3, Identity, administration and deployment remain outside this phase.

## Verification limits and remaining work

- Docker CLI/Engine is still unavailable. Docker image builds, Compose startup and containerized EF commands are prepared but unexecuted. This inherited Phase 1 limitation is not represented as a passed test.
- The frontend has no portfolio pages/contact UI yet. No Phase 3 responsive/localization/form user journey is claimed as implemented or tested. Backend `lang` selection is already functional.
- Authentication, administrator provisioning and secure CRUD tests belong to Phase 4. There are no public admin endpoints or fake login controls.
- The contact limiter is in-memory and sees the direct peer IP. Trusted proxy/BFF client attribution, multi-instance behavior and deployment security require the later phases. No arbitrary X-Forwarded-For trust was introduced.
- A backup catalog check is not a full backup restore rehearsal. Restore was not performed against the owner's database.
- The Phase 1 development-tooling audit findings were not re-audited or remediated in Phase 2. No claim of a complete security audit is made; the security review remains Phase 5.
- Profile/GPA/employment/project claims are sourced from the owner, not independently verified. Unknown employment end dates, URLs, images and detail sections are not invented. Review content before publication.

Local API/frontend verification processes and the workspace PostgreSQL cluster are stopped after the checks; the migrated database, seed data and backup remain on disk. See [README](../README.md) to start again, [API](API.md) for response contracts and [DATABASE](DATABASE.md) for migration/seed commands. See [PHASE_2_FILES](PHASE_2_FILES.md) for the complete created/modified file list.
