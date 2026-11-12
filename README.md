# Abdullah Akdeniz — Portfolio Platform

A phased Next.js + ASP.NET Core 10 + PostgreSQL portfolio project. Public EN/TR pages, themes, project details, contact persistence and secure administration are implemented. **Current scope: Phase 6B manual deployment documentation.** Phase 5E and 6A are conditionally completed; their documented limitations remain. See the [Turkish deployment guide](docs/DEPLOYMENT_GUIDE.md) and [Phase 6B verification](docs/PHASE_6B_VERIFICATION.md). Phase 6C requires separate approval; no deployment has occurred.

The subsequent [privacy update](docs/PRIVACY_UPDATE.md) restricts direct contact to the form and LinkedIn. Owner email/phone details are not part of the public contract. Submitted messages stay private in PostgreSQL; no notification email is sent.

See [frontend architecture](docs/FRONTEND.md), [Phase 3 verification](docs/PHASE_3_VERIFICATION.md) and [Phase 3 file inventory](docs/PHASE_3_FILES.md). Historical phase reports remain unchanged.

See [the roadmap](docs/ROADMAP.md), [architecture](docs/ARCHITECTURE.md), [Phase 2 verification](docs/PHASE_2_VERIFICATION.md), [API contracts](docs/API.md), [database workflow](docs/DATABASE.md) and [troubleshooting](docs/TROUBLESHOOTING.md). The [Phase 1 report](docs/PHASE_1_VERIFICATION.md) is retained as a historical record.

```mermaid
flowchart LR
    Browser --> Next[Next.js public pages / authenticated admin BFF]
    Next -->|Cached public GET| API[ASP.NET Core 10 API]
    Browser -->|Contact POST, explicit CORS| API
    API --> DB[(PostgreSQL 17)]
```

## Structure

```text
frontend/                    Next.js App Router, TypeScript, Tailwind CSS
backend/Portfolio.slnx        .NET 10 solution
backend/src/Portfolio.Api/    Public controllers, errors, rate limiting, OpenAPI, health
backend/src/Portfolio.Application/  DTOs, contact service, validation, persistence contracts
backend/src/Portfolio.Domain/       Content entities and relationships
backend/src/Portfolio.Infrastructure/  EF Core, migrations, seed, public queries, persistence
backend/tests/Portfolio.Tests/  xUnit tests against real disposable PostgreSQL databases
scripts/                     Local Windows helpers and cross-platform HTTP smoke tests
docs/                        Roadmap, architecture, setup troubleshooting, verification
docker-compose.yml           Local frontend/API/PostgreSQL orchestration
```

## Local Docker setup

Prerequisite: Docker Engine/Desktop with Linux containers and Compose v2 or newer. **This workspace already has migrated data in the Docker volume; use the short restart sequence below. Do not initialize a second native database.**

```powershell
docker desktop start
docker compose up -d
```

After source changes, run `docker compose build frontend` and `docker compose up -d frontend`. For a **new checkout with a new empty database**, use:

```powershell
./scripts/Initialize-LocalEnvironment.ps1
docker compose config --quiet
docker compose up -d postgres
docker compose build
docker compose run --rm api dotnet ef database update --no-build --project src/Portfolio.Infrastructure --startup-project src/Portfolio.Api
docker compose run --rm api dotnet run --project src/Portfolio.Api --no-build --no-launch-profile -- --seed
docker compose up --build -d
docker compose ps
node --test scripts/smoke-test.mjs
```

Open http://localhost:3000/en or http://localhost:3000/tr. The original **Check connections** screen is preserved at http://localhost:3000/diagnostics. API liveness: http://localhost:5080/health. Database readiness: http://localhost:5080/health/ready. Development OpenAPI: http://localhost:5080/openapi/v1.json.

On other operating systems, copy `.env.example` to `.env`, set a generated password using at least 24 letters/digits/underscores/hyphens, then run the Compose commands. Compose reads the root `.env`. Do not share or commit it. Services use internal DNS (`api`, `postgres`) inside containers, not host loopback URLs.

`docker compose stop` stops services and preserves containers and data. `docker compose down` also preserves the named database volume. Never add `-v` in ordinary development: it deletes the database volume. Rebuilding images is necessary after source changes with this development configuration.

## Native Windows setup (without Docker)

The following is an alternative for **new workspaces**, not a switch command for this migrated workspace. The old native data here is an offline rollback snapshot; see [database selection and backup history](docs/DATABASE.md). For fast frontend development with the current database, leave Docker PostgreSQL/API running, stop only `docker compose stop frontend`, then run `npm run dev` in `frontend/`.

Prerequisites: Node.js 22 LTS, .NET SDK 10, PostgreSQL 17 command-line tools. `global.json` accepts stable .NET 10 feature bands. A workspace-local SDK, if present at `.tools/dotnet`, is used by the API helper; otherwise install the official .NET 10 SDK yourself.

```powershell
# Run in the project root. Creates ignored local settings without overwriting existing files.
./scripts/Initialize-LocalEnvironment.ps1
# Uses an isolated workspace cluster, not your existing PostgreSQL service.
./scripts/Start-LocalPostgres.ps1
# Explicit schema/content initialization. Never performed automatically at API startup.
./scripts/Invoke-LocalDatabase.ps1 -Action Migrate
./scripts/Invoke-LocalDatabase.ps1 -Action Seed
# In terminal 1:
./scripts/Start-LocalApi.ps1
# In terminal 2:
cd frontend
npm ci
npm run dev
```

If PostgreSQL is installed elsewhere, pass `-PostgresBin 'C:\path\to\PostgreSQL\bin'`. The PostgreSQL start script creates a local database and random password; the separate migration command creates application tables. Stop native API/frontend with Ctrl+C and the owned database with `./scripts/Stop-LocalPostgres.ps1`. Data remains in `.local/postgres`.

Alternatively, use your own local PostgreSQL database and set `ConnectionStrings__DefaultConnection` before running `dotnet run --project backend/src/Portfolio.Api`. The API does not automatically load root `.env`; the PowerShell helper translates local settings into its environment. For shell sessions using the portable SDK, use `./.tools/dotnet/dotnet.exe` in place of `dotnet`.

## Build and verification

```powershell
dotnet restore backend/Portfolio.slnx --locked-mode --configfile backend/NuGet.Config
dotnet build backend/Portfolio.slnx --configuration Release --no-restore
# Requires the local PostgreSQL cluster; uses separate disposable test databases:
./scripts/Test-Backend.ps1
cd frontend
npm ci
npm run typecheck
npm run lint
npm test
npm run build
cd ..
# All three services must be running:
node --test scripts/smoke-test.mjs
```

The smoke suite executes real HTTP and database readiness checks. To verify a database outage, stop only the **workspace** database, set `$env:EXPECT_DATABASE_DOWN='1'`, and rerun the suite. Liveness must stay 200, readiness and frontend connectivity must return 503. Remove that variable and restart the workspace database afterward. In Compose use `docker compose stop postgres` / `docker compose start postgres`.

Backend tests cover contact validation, persistence, query contracts, publishing, CORS, rate limiting, database errors, relational constraints, seed idempotency and migration rollback/reapply. They require real PostgreSQL and fail explicitly if it is unavailable. The test fixture creates and deletes only its own randomly named `portfolio_tests_*` databases on a loopback server. `TEST_API_URL` and `TEST_FRONTEND_URL` override smoke-test defaults.

## Environment variables

| Variable | Consumer | Purpose |
| --- | --- | --- |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | Root Compose/native helpers | Isolated local DB name and credentials; password required |
| `POSTGRES_PORT` | Compose/native helpers | Host DB port, default 5433 |
| `API_PORT`, `FRONTEND_PORT` | Compose/native helper configuration | Host ports, defaults 5080 and 3000 |
| `API_INTERNAL_BASE_URL` | Next.js server only | Native `http://localhost:5080`; Compose `http://api:8080` |
| `NEXT_PUBLIC_API_BASE_URL` | Browser contact form | Non-secret public API URL; `http://localhost:5080` locally; embedded at production build time |
| `ConnectionStrings__DefaultConnection` | ASP.NET Core only | Required Npgsql key/value connection string |
| `ASPNETCORE_ENVIRONMENT` | ASP.NET Core | Development enables OpenAPI |
| `PORT` | ASP.NET Core | Optional explicit port, binds `0.0.0.0`; Compose sets 8080 |
| `ASPNETCORE_URLS` | ASP.NET Core | Native binding when PORT is unset |
| `AllowedOrigins__0` (and numbered entries) | ASP.NET Core | Explicit browser origins; no trailing slash or wildcard |
| `NEXT_TELEMETRY_DISABLED` | Next.js | Compose disables framework telemetry |
| `PORTFOLIO_TEST_POSTGRES` | Backend integration tests only | Local PostgreSQL connection with CREATE DATABASE permission; set by Test-Backend.ps1, never sent to frontend |

If you change native ports, update both API URLs in `frontend/.env.local`, set `$env:PORT='<frontend-port>'` before `npm run dev`, configure the API's allowed browser origin, and set smoke-test URLs. Compose wires local ports automatically. `NEXT_PUBLIC_API_BASE_URL` is a public origin, never a secret or database connection string.

## Deployment preparation

There are no default administrator credentials or public content CRUD endpoints. Administrators are explicitly provisioned; content management requires authorization. Phase 6A provides a separate production backend Dockerfile, environment templates and an inactive CI template; see [deployment architecture](docs/DEPLOYMENT_ARCHITECTURE.md) and [6A verification](docs/PHASE_6A_VERIFICATION.md). Phase 6B documents owner-executed deployment. Production migration/provisioning must not use local helpers that load `.env`. No push, deployment or external resource creation was performed.
# Phase 4 administration

The implemented local admin workspace is at `/en/admin` and `/tr/admin`.
See [authentication](docs/AUTHENTICATION.md), [admin operations](docs/ADMIN_DASHBOARD.md)
and [current verification](docs/PHASE_4_VERIFICATION.md). Provision an owner account
explicitly with `./scripts/Provision-Administrator.ps1`; no default credentials exist.
Phase 4 final browser verification is still tracked separately from implementation.
Subsequent Phase 5 approvals and conditional acceptance are recorded in [Phase 5 verification](docs/PHASE_5_VERIFICATION.md). Phase 6B is documentation only; the complete owner workflow is in [DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md). Its commands are instructions for the owner, not evidence of executed cloud operations.
