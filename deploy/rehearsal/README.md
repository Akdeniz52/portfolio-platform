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
before dropping them. The image suite requires a fresh rehearsal cluster,
the reviewed Phase 6C-02 migration SQL and the local production image. It
prepares the schema and restricted runtime role, then inserts a synthetic
profile. It independently checks its temporary API container before stop or
removal and verifies PostgreSQL identity before pause and after unpause.
Cleanup-Phase4TestAdministrator.ps1 now removes only the rehearsal fixture and
its sessions from the independently verified database.

Start-LocalPostgres.ps1, Stop-LocalPostgres.ps1, Invoke-LocalDatabase.ps1,
Start-LocalApi.ps1 and Provision-Administrator.ps1 are development operations
and are outside the rehearsal test flow. The PostgreSQL cleanup command from
6C-01A still requires the PostgreSQL-only resource layout. Once API and
frontend are introduced, remove those containers using their own verified
lifecycle before PostgreSQL cleanup. Follow the staged phase plan for building,
migrating and provisioning the rehearsal stack.

## Phase 6C-02 database recovery

From the repository root, build the Release API and generate the migration script
using the pinned EF tool, as described in DEPLOYMENT_GUIDE.md section 6.2. Use
`.local/phase6c02-migrations.sql` as the output path. The recovery command checks
the SHA-256 of the reviewed SQL. Changes to migrations or generated SQL require
reviewing the new artifact and updating that check with evidence.

    $env:REHEARSAL_PROJECT = 'portfolio-6c-rehearsal'
    node deploy/rehearsal/guard.mjs start
    node deploy/rehearsal/guard.mjs database-recovery
    node deploy/rehearsal/guard.mjs cleanup
    node deploy/rehearsal/guard.mjs preflight

The recovery command requires an empty source database and applies the idempotent
SQL twice under a dedicated schema migration role. A separate runtime role gets
application CRUD privileges. Both roles use temporary generated passwords sent
through stdin. An explicit PostgreSQL socket and verified container ID bind all
queries to the disposable server. The restore target is a separate database in
that same isolated PostgreSQL container, initialized from template0 only after
absence is verified. Its own marker includes the instance and cluster identity.
The backup remains inside the disposable container and cleanup removes it.

The runtime role cannot change schema, read migration history, modify the marker,
call pg_control_system, or connect to the unrelated postgres database. Database
comments remain publicly readable PostgreSQL catalog metadata. The disposable
marker is nonsecret and its integrity is protected by database ownership.

Custom-format pg_dump and pg_restore --single-transaction --no-owner
--no-privileges exercise the tool format used in the manual Neon workflow.
Restore ownership and grants must be assigned explicitly by the owner on a real
target. This rehearsal uses local sockets and superuser bootstrap capabilities.
Neon direct endpoint TLS, available role privileges, provider recovery retention,
network interruptions and service latency require owner verification. The
restored target here is a separate database on the same server, so cross-server
extensions, versions and role mapping remain future deployment checks.

## Phase 6C-03 production API image

Build the production image locally from the repository root. Generate the
reviewed migration SQL as described above. Use a fresh rehearsal cluster.

    docker build --file backend/Dockerfile.production --tag portfolio-api:phase6c backend
    $env:REHEARSAL_PROJECT = 'portfolio-6c-rehearsal'
    node deploy/rehearsal/guard.mjs start
    ./scripts/Test-ProductionImage.ps1
    node deploy/rehearsal/guard.mjs verify
    node deploy/rehearsal/guard.mjs cleanup
    node deploy/rehearsal/guard.mjs preflight

The test runs migration setup, probes healthy and invalid production runtime
configurations and pauses only the verified disposable PostgreSQL container to
exercise real readiness loss. The published HTTP ports are bound to loopback.
See [verified results and scope](../../docs/PHASE_6C_03_VERIFICATION.md).

## Phase 6C-04A production frontend

Use a reviewed Phase 6C-02 migration SQL artifact, a local production API image
and a fresh rehearsal cluster. The HTTP checks need the ignored local privacy
baseline used by scripts/test-public-privacy.mjs.

    docker build --file backend/Dockerfile.production --tag portfolio-api:phase6c backend
    $env:REHEARSAL_PROJECT = 'portfolio-6c-rehearsal'
    node deploy/rehearsal/guard.mjs start
    node deploy/rehearsal/guard.mjs frontend-tests
    node deploy/rehearsal/guard.mjs cleanup
    node deploy/rehearsal/guard.mjs preflight

The harness copies current tracked and nonignored untracked frontend source and
installed dependencies to a fresh .local/phase6c04a-* directory. It omits env
files and does not use the development .next. It checks that port 55080 refuses
connections before and after building. The harness checks the first request
after the API starts using the prior cache. It then restores a pristine copy
of the same build for the healthy API scenario. The API at 127.0.0.1:55080 reads
independently verified synthetic PostgreSQL data. The temporary Next.js
process owns loopback port 55300 and the harness stops only that process.

The canonical origin is a reserved HTTPS name used for metadata and admin
configuration. Tests use HTTP on loopback. Public API origin is compiled into the
client bundle for this local build. The deployment preflight separately checks
the five required variables using reserved HTTPS origins and rejects a local
API origin. Ignored .local logs contain the actual evidence. The temporary
source, dependency and build snapshot is discarded at the end.

## Phase 6C-04B local HTTPS

Prerequisites: fresh guarded PostgreSQL, the reviewed migration SQL, the current
production API image (`portfolio-api:phase6c`), and the existing local frontend
image (`abdullah-portfolio-frontend:latest`). The latter supplies Linux Node and
dependencies only: the harness checks its package-lock and Next version, copies
current worktree sources into a separate container directory, then runs the real
`next build` and `next start` with production settings. No development container
or mounted development files are used. Git OpenSSL is used locally; alternatively
set `REHEARSAL_OPENSSL` to an installed OpenSSL executable.

    $env:REHEARSAL_PROJECT = 'portfolio-6c-rehearsal'
    node deploy/rehearsal/guard.mjs start
    node deploy/rehearsal/guard.mjs https-tests
    node deploy/rehearsal/guard.mjs verify
    node deploy/rehearsal/guard.mjs cleanup
    node deploy/rehearsal/guard.mjs preflight

| Temporary service | Exposure |
| --- | --- |
| `portfolio-6c-rehearsal-https-proxy` | 127.0.0.1:55443 and 127.0.0.1:55444, TLS only |
| `portfolio-6c-rehearsal-https-frontend` | Private rehearsal bridge, HTTP 3000 |
| `portfolio-6c-rehearsal-https-api` | Private rehearsal bridge, HTTP 8080 |

The frontend origin is `https://portfolio.example.invalid:55443`, API origin is
`https://api.example.invalid:55444`. Only test clients map these reserved names to
loopback and trust the temporary CA. No hosts-file, firewall, system CA or browser
security changes are required. Next uses the verified internal API address for
server calls; the public browser API setting uses HTTPS. This split is a local
rehearsal configuration, not an exemption from the hosted deployment validator.

The proxy has fixed upstreams, rejects unexpected Host/absolute-form requests,
and replaces incoming forwarding metadata with its observed peer and HTTPS host.
API trust is restricted to the inspected proxy container IP and API hostname;
all other sources remain untrusted. IP stability is checked against Docker's
network endpoint. No provider IP ranges are assumed.

Each peer has the existing project/instance/disposable labels plus a fresh
`portfolio.rehearsal.https` nonce. Creation IDs, immutable image IDs, exact
commands/env/labels, network attachments, mounts and loopback bindings are
rechecked together with the PostgreSQL marker before lifecycle operations.
The runner removes only those verified peers, then deletes its controlled
`.local/phase6c04b-*` source/certificate directory. Guarded PostgreSQL cleanup
is separate. Identity mismatch deliberately leaves resources for inspection:
do not use global cleanup or delete by name. Retained private logs are ignored.

See [actual results and limitations](../../docs/PHASE_6C_04B_VERIFICATION.md).

## Phase 6C-05A HTTPS authentication

Use the same prerequisites and a fresh guarded PostgreSQL cluster. Run
`node deploy/rehearsal/guard.mjs https-auth-tests` in place of `https-tests`.
This adds the real production administrator provisioner, TLS-verified login
and the existing frontend dependency's in-memory cookie jar. The test checks
the session hash and expiration in PostgreSQL, exercises the BFF's CSRF
contract, logs out through the BFF and removes only the verified fixture
administrator. Fixture credentials and private SQL values travel through
stdin. Follow with guarded `verify`, `cleanup` and `preflight`.

See [results and exact scope](../../docs/PHASE_6C_05A_VERIFICATION.md).

## Phase 6C-05B-1 authorization and CSRF

With the same fresh-cluster prerequisites, run
`node deploy/rehearsal/guard.mjs https-audit-tests`.
The source-derived endpoint matrix adds six authorization states, gateway
checks, eleven CSRF variants and unpublished-project checks. Each HTTP mutation
revalidates Docker and PostgreSQL identities. The fixture's role, expiry and
publication changes are restored before supported application logout and
fixture removal. Finish with the usual guarded verify/cleanup/preflight.
See [audit evidence and limits](../../docs/PHASE_6C_05B_1_VERIFICATION.md).

## Phase 6C-05B-2 session lifecycle

With a fresh guarded cluster and the same reviewed image prerequisites, run
`node deploy/rehearsal/guard.mjs https-lifecycle-tests`, then guarded
verify/cleanup/preflight. The runner restarts only its captured API/frontend
container IDs. The frontend restarts the same production build. Fixed upstream
and proxy-trust IPs must continue matching inspected network identities.

Before PostgreSQL pause, connected marker verification is mandatory. During
the pause, independent Docker container, network, volume and peer checks remain
active. The runner unpauses only that verified database ID in finally, then
rechecks the live PostgreSQL marker and readiness. Short database timeouts are
rehearsal-only settings. Temporary extra sessions are logged out through the
application. The original fixture is removed by the existing auth cleanup.
See [lifecycle evidence](../../docs/PHASE_6C_05B_2_VERIFICATION.md).

## Cache/outage investigation (6C-07A)

Use `https-cache-cold-tests` and `https-cache-warm-tests` with the existing guard
CLI, explicit rehearsal project and current API image. Each requires a fresh
guarded database; run guarded cleanup/start between them. The cold run builds
with the verified API stopped; the warm run builds online, then stops the API
before its first public request. Both use real Next production runtime and
sample natural recovery through 360 seconds. The warm run additionally tests
a successful cache through a 315-second API outage, process restart and real
authenticated publication changes. Allow the actual time windows to elapse.

These are diagnostic workflows, not tests that assume every publication result
is safe. Check `securityCheck:false` and the final finding count in ignored
`.local/phase6c07a-*-measurements.jsonl`. Primary recovery never clears caches,
invalidates tags, restarts Next or rebuilds. All API stops/restarts still verify
the real Docker peers and disposable PostgreSQL marker. Read the investigation
report before interpreting a cache HIT, an interrupted run, or a 500 sitemap.

`https-cache-publication-tests` repeats only the authenticated publication
investigation with a fresh guarded database and online production build. It
does not repeat the timed 300-second recovery measurements. Publication checks
include streamed project-card markup outside `main`; confidentiality checks
scan the entire response, including embedded RSC, rather than only visible text.

For the 6C-07B-2A remediation regression, use `https-cache-secure-tests` with
the same explicit project, fresh guarded database and current API image. It
enforces zero publication findings, checks HTML/RSC/HEAD no-store headers,
restarts the frontend while the API is offline, and inspects runtime cache
artifacts for absent project DTOs/HTML and retained 300-second profile entries.
The 6C-07B-2B extension also checks three parallel sitemap reads per state:
valid XML/current EN/TR URLs on 200, generic location-free 503 on outage,
no-store browser/CDN headers, and recovery without rebuilding.
The 6C-07B-2C extension starts this secure run with the API offline during a
fresh build and first runtime reads, including a second offline frontend process
and recovery without a frontend restart. Warm lifecycle states additionally test
concurrent conditional and RSC/prefetch requests and recovery before restart.
Sequential processes share local artifacts; this does not simulate Vercel edges.

## Independent rate-limit review (6C-06B-3)

With a fresh, guarded disposable database and the current production API image,
run `node deploy/rehearsal/guard.mjs https-rate-review-tests` with the same explicit
`REHEARSAL_PROJECT` and Docker configuration as the HTTPS commands below.
This reuses verified Docker/PostgreSQL identities, temporary CA trust, normal
authentication fixture cleanup and the lifecycle lock. No development target
fallback exists. Finish with guarded `verify`, `cleanup` and `preflight`.

The new audit sends seven bounded negative/concurrency groups (152 HTTPS
requests), including a legitimate login/logout. Concurrent bursts inspect peers
and the connected disposable marker immediately before and after each burst,
pin the inspected proxy container ID and verified CA/SNI, and accept at most 80
requests. They do not skip identity guards or reset the running API's counters.
The parent harness also runs its existing HTTPS/authentication/privacy checks.
See `docs/PHASE_6C_06B_3_REVIEW.md` for evidence and provider-specific limitations.

## Phase 6C-06A rate-limit measurement

With the same fresh guarded cluster and reviewed local image prerequisites, run
`node deploy/rehearsal/guard.mjs https-rate-tests`, then guarded
verify/cleanup/preflight. Production policies and proxy trust stay unchanged.
The new transport reinspects Docker peers and the connected database marker
before every POST. Requests, credentials and the temporary CA travel on stdin.
No target URL, skip-guard switch or publicly reachable IP-override endpoint exists.

Distinct clients are Linux loopback source addresses inside the verified proxy
container, making real TLS requests through its existing listener. They are not
independent internet clients. Separate internal HTTP probes from the verified
proxy/frontend test trusted/untrusted socket behavior and controlled header
chains; they are reported separately from HTTPS requests. Each bucket measurement
must finish in under 55 seconds; otherwise the runner fails instead of inferring
an identity across a minute boundary. No limiter reset or clock change is used.
The synthetic contact is removed, the disposable account lockout is restored,
and the existing auth fixture revokes its session and removes the user.
See [measurements and proposed follow-up](../../docs/PHASE_6C_06A_VERIFICATION.md).

## Phase 6C-06B-2B BFF attribution

Run `node deploy/rehearsal/guard.mjs https-bff-rate-tests` with the same fresh
cluster/image prerequisites, then guarded verify/cleanup/preflight. The new audit
supersedes 06A's historical login expectations after the backend contract change.
It uses actual production Next.js → HTTPS gateway → backend requests. Frontend
DNS is pinned to the captured proxy IP with an inspected ExtraHosts contract;
the disposable CA is provided only to that container through NODE_EXTRA_CA_CERTS.
The server certificate's hostname and chain remain verified.

The proxy signs its observed frontend client address with a rehearsal-only,
purpose-separated HMAC using the ephemeral gateway key. It strips caller proofs
and provider headers, and logs no client addresses or proof values. The BFF's
rehearsal mode requires the exact local test origin and a valid proof; plain
forwarded headers are insufficient. This is a controlled local contract, not
evidence of Vercel ingress. No public IP-override endpoint is exposed.

The test waits for a real minute reset, exhausts A's client bucket, successfully
authenticates B, revokes B's session, simulates NAT via one observed source peer,
and checks unknown/direct gateway rejection and the 60/minute aggregate ceiling.
Unknown attribution is tested directly through the HTTPS API; missing/invalid
BFF proof fallback is additionally covered by unit tests. No session restart or
outage scenario is added. See [results](../../docs/PHASE_6C_06B_2B_VERIFICATION.md).
