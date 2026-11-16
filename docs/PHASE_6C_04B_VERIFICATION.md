# Phase 6C-04B — isolated local HTTPS

## Scope and architecture

Only the local TLS/proxy rehearsal is covered. The existing guard creates a
dedicated PostgreSQL cluster and verifies its persistent disposable marker.
The reviewed migration/recovery harness prepares synthetic profile/project data.
No development records, administrator accounts or historical messages are copied.

The production .NET 10 API image and Next.js 16.4.3 production build run on the
verified rehearsal bridge. Neither application publishes a host port. A temporary
Node TLS proxy publishes only `127.0.0.1:55443` and `127.0.0.1:55444`.
Frontend and API public origins are respectively
`https://portfolio.example.invalid:55443` and `https://api.example.invalid:55444`.
Test clients resolve these names to loopback without changing Windows DNS/hosts.
Next's server-side API address is internal HTTP; browser configuration is HTTPS.

The existing local frontend image supplies Linux Node and installed dependencies.
Its lockfile and Next version must match current source. Current tracked and
nonignored untracked frontend files are copied into a separate writable container
directory for `next build`/`next start`. Development `.next`, env files and bind
mounts are excluded. This is a rehearsal runtime, not a new production frontend
Docker image or a Vercel/Render proxy dependency.

## TLS and forwarding boundary

OpenSSL creates a two-day disposable CA and a one-day leaf certificate with both
exact DNS SANs. Client trust is explicit; certificate verification remains enabled.
No Windows trust store, firewall, browser security or hosting setting is changed.
Private keys are passed on stdin into the proxy's writable tmpfs and removed with
its verified lifecycle. The proxy root filesystem remains read-only.

The proxy rejects incorrect Host and absolute-form proxy requests. It strips
client `Forwarded`, `X-Forwarded-*`, `X-Original-*`, `X-Real-IP` and hop-by-hop
metadata, then supplies the observed socket peer, fixed public host and HTTPS
scheme. ASP.NET Core now supports optional explicit proxy configuration. It is
disabled by default, rejects incomplete/broad settings, clears implicit trust,
and accepts one symmetric hop only from exact configured peer IPs and DNS hosts.
The rehearsal supplies only the independently inspected proxy IP. Automatic
unrestricted forwarded-header configuration is rejected.

Container IDs, image IDs, labels/nonces, commands, environment, network/IP,
bindings and mounts are checked with the database marker before lifecycle
operations. A mismatched identity stops cleanup rather than guessing ownership.

## Executed verification

Final real HTTPS run: **30/30 passed**. Guarded cleanup and development-data
preservation checks passed. Phase 6C-04B is complete; 6C-05 has not started.

| Suite | Result | Evidence type |
| --- | --- | --- |
| Rehearsal/deployment guard tests | 90/90 | Automated fixtures and rejected CLI invocations; not live Docker proof |
| ForwardedProxy + ProductionConfiguration tests | 23/23 | .NET middleware/configuration tests; no database connection |
| Existing frontend regressions | 119/119 in 14 files | Vitest/JSDOM, not browser sessions |
| Disposable database preparation/recovery | 25/25 | Real PostgreSQL; includes one simulated invalid restore identity |
| TLS/proxy/public HTTP/privacy checks | 30/30 | Real Docker and HTTPS |

The real run verified trusted TLS 1.2/1.3 negotiation and rejected untrusted CA,
wrong hostname and malformed trust material. Both locale homepages, project
lists/details and public APIs returned 200; unknown routes returned 404. Root
redirects stayed on the public HTTPS origin; wrong Host returned 421 and
absolute-form proxy requests returned 400. Backend logs confirmed HTTPS scheme
recognition from the verified proxy and ignored forwarding from the separate
frontend container. Spoofed forwarding/client-IP values were replaced.

Contact preflight allowed only the configured origin; invalid/development origins
received no CORS grant. Invalid empty contact input returned 400 and preserved
the original fixture hash. Admin iframe/nosniff/no-store protections remained,
unauthenticated BFF access returned 401, and cross-origin mutation returned 403.
HTML, RSC and 27 static client artifacts passed private-value/internal-address
checks. No admin was created and no cookie-security relaxation was introduced.

Final cleanup revalidated and removed the three application peers, PostgreSQL,
its dedicated volume and network. Temporary source/certificate directories were
absent and ports 55432/55443/55444 were released. The newly created API image tag
was removed after immutable-ID and attachment checks; other images and build
cache were preserved. All development public-table
fingerprints, three container IDs/states and six pre-existing worktree file hashes
matched their initial values; all three development services were healthy.

Commands from the repository root (Docker/OpenSSL executable overrides are
documented in `deploy/rehearsal/README.md`):

```powershell
docker build --pull=false -f backend/Dockerfile.production -t portfolio-api:phase6c backend
$env:REHEARSAL_PROJECT = 'portfolio-6c-rehearsal'
node deploy/rehearsal/guard.mjs start
node deploy/rehearsal/guard.mjs https-tests
node deploy/rehearsal/guard.mjs verify
node deploy/rehearsal/guard.mjs cleanup
node deploy/rehearsal/guard.mjs preflight
node --test deploy/rehearsal/guard.test.mjs deploy/rehearsal/test-targets.test.mjs deploy/rehearsal/database-recovery.test.mjs deploy/rehearsal/https-rehearsal.test.mjs scripts/test-deployment-env.mjs
.tools/dotnet/dotnet.exe test backend/Portfolio.slnx -c Release --no-restore --filter 'FullyQualifiedName~ForwardedProxyTests|FullyQualifiedName~ProductionConfigurationTests'
# From frontend/:
node node_modules/vitest/vitest.mjs run --reporter=dot
```

The local SDK test command used the repository's existing DOTNET_ROOT,
DOTNET_CLI_HOME and NUGET_PACKAGES paths. Ignored `.local/phase6c04b-*` logs
record results; no certificate, credential or backup is staged.

Early attempts stopped on environment array ordering, Docker archive copy into a
read-only container, and a negative Host test whose TLS SNI followed that Host.
The runner now compares env pairs independent of order, writes keys into tmpfs
through stdin, and fixes TLS SNI to the actual target separately from HTTP Host.
The privacy scanner distinguishes JavaScript password property assignments from
connection strings while retaining exact sensitive-value/internal-address checks.
The final data assertion compares contact-record hashes against the preparation
baseline: the recovery fixture intentionally contains one synthetic message, so
assuming an empty contact table would be incorrect. It also checks that no
administrator is created.
The first stopped attempt required an explicitly inspected ID/nonce/marker-based
recovery; subsequent failed attempts cleaned their verified application peers and
temporary keys automatically. Each retry used a fresh guarded database.

## Boundaries and follow-up

- This is HTTPS client evidence, not browser visual/hydration or hosted TLS evidence.
- No full administrator login/session rehearsal was performed; that remains 6C-05.
- Docker Desktop's translated socket peer is not proof of per-visitor identity or
  rate-limit fairness. Provider proxy trust/rate limits remain 6C-06.
- **OPEN for 6C-07:** 6C-04A saw unavailable public pages, sitemap HTTP 500 during
  outage, and one subsequent unavailable homepage served with `X-Nextjs-Cache: HIT`.
  This does not prove a permanent cache defect. Time-based cache recovery and
  sitemap outage behavior still require investigation. No cache rewrite was made.
- CORS controls browser access; it is not authentication for the public contact
  API. Only OPTIONS and an invalid empty JSON body are used here; no message is
  submitted successfully. Secure cookie settings are unchanged.

## Changed files

- `backend/src/Portfolio.Api/Program.cs`
- `backend/src/Portfolio.Api/ForwardedProxyConfiguration.cs`
- `backend/tests/Portfolio.Tests/ForwardedProxyTests.cs`
- `deploy/rehearsal/guard.mjs`, `README.md`
- `deploy/rehearsal/https-identity.mjs`, `https-proxy.mjs`
- `deploy/rehearsal/https-rehearsal.mjs`, `https-rehearsal.test.mjs`
- `deploy/render/.env.example`
- `docs/DEPLOYMENT_ARCHITECTURE.md`, `docs/PHASE_6C_04B_VERIFICATION.md`

Pending Mersin seed/test and frontend visual work is outside this change.
