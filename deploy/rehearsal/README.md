# Phase 6C-01A rehearsal resource manifest

| Resource | Expected identity |
| --- | --- |
| Compose project | portfolio-6c-rehearsal |
| PostgreSQL container | portfolio-6c-rehearsal-postgres |
| Database and role | portfolio_6c_disposable / rehearsal_user |
| Named volume | portfolio-6c-rehearsal-data |
| Dedicated bridge network | portfolio-6c-rehearsal-network |
| PostgreSQL host binding | 127.0.0.1:55432 → 5432/tcp |

Resources carry the Compose project label, their Compose logical resource label,
portfolio.rehearsal=phase-6c-01a, portfolio.disposable=true and a random
portfolio.rehearsal.instance label created for that startup.

From the repository root on Windows with local Docker Desktop and the
postgres:17-bookworm image already present, run these in order.

    node deploy/rehearsal/guard.mjs preflight
    node deploy/rehearsal/guard.mjs start
    node deploy/rehearsal/guard.mjs verify
    node deploy/rehearsal/guard.mjs cleanup
    node deploy/rehearsal/guard.mjs preflight

If Docker is missing from PATH, set REHEARSAL_DOCKER to the local Docker
executable. The guard pins commands to a local Windows Docker pipe.
The passive port check opens no listener. Docker enforces the binding
when it starts the container.

Startup checks the rendered Compose configuration and requires unused resource
names, an empty rehearsal project and an available port. It uses a generated
rehearsal password and a generated instance label. Compose loads no development
environment file and uses the existing local image. Startup checks the newly
created resources before starting PostgreSQL. Once PostgreSQL is ready, startup
checks that the database is fresh and writes a database comment containing the
instance label and the PostgreSQL cluster identifier. Existing resources prevent
startup. The guard has no command to mark an existing database.

Verification inspects Docker labels, IDs, mounts, network and port bindings
and checks that no other container uses the volume. It queries PostgreSQL over
an explicit Unix socket inside the verified container and compares the database,
role, instance marker and cluster ID. Subsequent tools need to bind their own
operations to that verified target. These commands do not run migrations or
create application administrators.

Cleanup performs the same live verification, then removes the verified container
and network by ID. Docker named volumes have no immutable ID, so cleanup
rechecks the volume creation time, instance label and attachments before removing
the exact volume name. The guard serializes its own start and cleanup commands.
Run them without concurrent manual Docker changes. If the marker is missing or
startup or cleanup is interrupted, commands may refuse to proceed and leave
resources for inspection. Keep them in place until their ownership is established.
A leftover rehearsal.tmp lock after a process crash requires checking that no
guard process is active before removing the lock. Avoid Compose down, prune, or
manual deletion based on resource names.

## Phase 6C-01B test targeting

Set the test project explicitly in the PowerShell session.

    $env:REHEARSAL_PROJECT = 'portfolio-6c-rehearsal'
    node --test deploy/rehearsal/guard.test.mjs deploy/rehearsal/test-targets.test.mjs

The checked HTTP, admin, cache, publication, diagnostics, privacy and performance
scripts derive their addresses from the verified stack. The rehearsal API uses
127.0.0.1:55080 → 8080/tcp and the frontend uses
127.0.0.1:55300 → 3000/tcp. The fault-injection process reserves
127.0.0.1:55302. No TEST_API_URL, TEST_FRONTEND_URL or local Compose fallback
is used. HTTP writes and outage transitions recheck identities immediately
before use. Redirects are handled manually so requests with credentials cannot
follow a redirect to another origin.

Later phase prerequisites for the HTTP suite:

- Create the API and frontend containers from reviewed local images tagged
  portfolio-api:phase6c and portfolio-frontend:phase6c. Use container names
  portfolio-6c-rehearsal-api and portfolio-6c-rehearsal-frontend, the same
  Compose project and instance labels as PostgreSQL, and Compose service labels
  api and frontend. The guard checks the image IDs, exact runtime commands,
  network membership, loopback bindings and absence of mounted files or volumes.
- Use only the rehearsal bridge. The API must reach PostgreSQL at the exact
  Docker hostname portfolio-6c-rehearsal-postgres and port 5432. Set the API
  connection format to Host=<name>;Port=5432;Database=portfolio_6c_disposable;Username=<role>;Password=<64 lowercase hex characters>.
  Use a dedicated rehearsal role. The frontend runtime uses
  API_INTERNAL_BASE_URL=http://portfolio-6c-rehearsal-api:8080 and
  NEXT_PUBLIC_API_BASE_URL=http://127.0.0.1:55080. Use its loopback URL
  as ADMIN_APP_ORIGIN for local HTTP or https://portfolio.example.invalid
  for HTTPS cookie configuration tests. The latter still uses local HTTP transport.
  Configure the API test CORS origin as https://portfolio.example.invalid.
- Use a separately provisioned disposable fixture in .local/phase6c-admin.json.
  The test scripts require an address matching phase4-<32 hex characters>@example.invalid
  and a password. They never load the historical Phase 4 fixture. The cache fault
  test additionally needs a separate trusted Next.js production build and
  dependencies in .local/phase6c-frontend, without environment files. It checks
  that only the spawned process owns the fault port before issuing requests.

Test-Backend.ps1 and Test-ProductionImage.ps1 start from the verified
PostgreSQL-only rehearsal. The backend fixture verifies the cluster marker over
the actual published connection before creating its random test databases and
before dropping them. The image suite uses a read-only SQL session for the
valid scenarios and independently checks its own temporary container before
stop or removal. Its content assertions require seeded rehearsal data.
Cleanup-Phase4TestAdministrator.ps1 now removes only the rehearsal fixture and
its sessions from the independently verified database.

Start-LocalPostgres.ps1, Stop-LocalPostgres.ps1, Invoke-LocalDatabase.ps1,
Start-LocalApi.ps1 and Provision-Administrator.ps1 are development operations
and are outside the rehearsal test flow. The PostgreSQL cleanup command from
6C-01A still requires the PostgreSQL-only resource layout. Once API and
frontend are introduced, remove those containers using their own verified
lifecycle before PostgreSQL cleanup. Follow the staged phase plan for building,
migrating and provisioning the rehearsal stack.
