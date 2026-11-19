# Phase 6C-06B-2A — backend login throttling

Scope: backend portion of the approved 06B-1 design, based on `226f301`.
No Next.js attribution or Retry-After changes; those require 06B-2B approval.

## Contract and implementation

Only the login endpoint carries `LoginRateLimitedAttribute`. After routing,
authentication and authorization, the global ASP.NET limiter applies two ordered
framework partitioned fixed-window limiters to this endpoint; other endpoints
receive no-op leases from this chain. Contact retains its separate 5/minute IP
policy. Gateway validation reuses `AdminGateway.Allowed` and its constant-time
comparison before examining attribution. The controller retains its own gateway
check. Validation after rate limiting rejects disallowed input before MVC model
binding, password hashing or session creation.

| Gateway / attribution | First quota | Subsequent action |
| --- | --- | --- |
| Valid, single `X-Admin-Client: v1:<64 lowercase hexadecimal characters>` | Per attributed client: 15/minute | Aggregate login: 60/minute, then normal credential/role checks |
| Valid, header absent | Fixed unknown partition: 15/minute | Same aggregate, existing BFF remains compatible |
| Valid, header malformed/empty/repeated/wrong version | Fixed malformed partition: 15/minute | 400; no aggregate or credential processing |
| Missing/invalid gateway, any attribution | Fixed rejected partition: 15/minute | 403; no aggregate or credential processing |
| Exhausted applicable quota | — | 429, no-store, existing numeric Retry-After |

Header values are bounded to exactly 67 characters, with a literal `v1:` prefix.
They represent the future BFF's domain-separated HMAC-SHA256 digest of a
canonical ingress IP, not raw IP, cookie, email or browser-supplied random ID.
The backend cannot prove the digest's IP provenance: trust depends on the
gateway-authenticated BFF generating it correctly over HTTPS. Merely supplying
the header without the gateway cannot allocate arbitrary quota partitions.
Whitespace, uppercase hex, comma lists and duplicated fields are invalid. A
transport that entirely drops an empty field necessarily produces the documented
unknown-client behavior instead.

All windows are one minute, queue length zero, automatic replenishment. Client
acquisition runs before aggregate acquisition, so an already-limited client
cannot keep spending aggregate permits. When aggregate acquisition fails, an
already-acquired fixed-window client permit is not refunded; this conservative
behavior is intentional. Framework leases/counters handle parallel requests.
The singleton owns and disposes both inner limiters and the chain explicitly.

Known limitations: quotas reset on process restart and are not shared across
backend instances. Multiple BFF instances will share these quotas only when they
send consistent authenticated attribution to the same backend process. NAT users
share an attributed IP budget. Aggregate exhaustion can still deny new logins;
60/minute is an abuse ceiling, not a load-capacity measurement. A compromised
gateway can impersonate attribution; this does not bypass password, role or
session checks. No identifiers or secrets were added to application logging.

**The BFF currently sends no attribution and still shares the 15/minute unknown
budget. The fairness defect is not resolved by this backend-only phase.**

## Verification

No real provider or
production HTTPS deployment is part of this task. TestServer HTTP checks execute
the actual ASP.NET middleware/limiters; they do not prove TLS or Vercel ingress.
PostgreSQL integration checks use the existing independently verified disposable
rehearsal project and marker, never development connection settings.

Executed results:

- Pre-change proxy/contact validation: **28/28**.
- New limiter HTTP/middleware tests: **14/14**, using actual framework counters,
  including 40 parallel requests (15 allowed), 100 distinct-client parallel
  requests (60 allowed), client-denial aggregate preservation, malformed and
  repeated headers, unknown/rejected budgets and an actual **61-second** wait
  verifying both client and aggregate window replenishment.
- Guarded backend Release suite: **160/160**, including existing credential,
  account lockout, authorization, session, privacy, security header, direct API
  and contact/honeypot/spoofing regressions. It includes the first attribution
  integration test and all 14 limiter tests above; counts are not additive.
- After adding the successful attributed-login/role/logout test, focused current
  PostgreSQL attribution integration tests: **2/2**. One overlaps the full suite;
  combined verified coverage is **161 distinct backend test cases**. This final
  focused command rebuilt the current Release application and tests.
- Existing Node guard/target/HTTPS identity regression checks: **71/71**. These
  use mocks/configuration/negative dispatch checks, not live Docker evidence.

PostgreSQL tests used actual isolated PostgreSQL via the guarded `backend-tests`
command. A final ignored focused runner called `requireTestProject` and
`inspectExisting` (actual Docker plus connected marker validation), pinned the
container/instance again before invoking .NET and passed credentials only in
the child environment. DatabaseFixture independently verifies the marker on
the same connection used to create each random disposable test database.
HTTP requests use in-process TestServer and actual application middleware;
production Docker backend/TLS/BFF integration was **not** executed in this task.
No mocks replace the rate limiter or PostgreSQL in backend integration tests.

Initial test runs had one failure: HttpClient dropped the empty header instead
of sending a present-empty field. The expectation incorrectly treated it as
malformed. The corrected regression sets the actual ASP.NET header collection
directly and proves 400; absence is separately verified as unknown. No production
validation was weakened. An overlapping preliminary Debug build also emitted
a file-copy retry warning while another testhost held the test assembly; final
Release runs completed successfully. Final checks have **zero failures/skips**.

Evidence remains ignored locally in `.local/phase6c06b2a-*` logs and the existing
`.local/test-results/phase6c-backend.trx`; credentials, backups and raw private
records are not committed. Commands used the pinned local SDK with `--no-restore`
for focused checks; the existing guarded runner additionally performs its normal
locked restore. No new dependencies were introduced.

## Cleanup and working tree

`verify`, `cleanup`, `preflight` all passed. Random fixture databases were removed
by DatabaseFixture; the guard removed only its verified rehearsal PostgreSQL
container, network and disposable volume. No API/frontend rehearsal containers,
TLS keys or runtime image were created for this task. Temporary ports 55432,
55443 and 55444 are released.

Development database before/after fingerprints are identical. All three
development container IDs/states are unchanged and healthy. Six pre-existing
Mersin/frontend file hashes are identical. These files are preserved outside the
task commit: `PortfolioSeeder.cs`, `PublicApiTests.cs`, frontend `next-env.d.ts`,
public locale `layout.tsx`, `globals.css`, untracked `pointer-glow.tsx`.

Task files: `Program.cs`, `Controllers/AdminSessionController.cs`, new
`LoginRateLimiting.cs`, `LoginRateLimitingTests.cs`,
`LoginAttributionIntegrationTests.cs`, and this verification report. Existing
gateway, Identity, authorization, CSRF, frontend and database schema code remain
unchanged. Staged path/diff and private-value/secret-pattern checks are required
before the local task commit.

6C-06B-2A is complete; ready for separately approved 6C-06B-2B implementation and
full HTTPS BFF attribution verification. Shared unknown-client fairness and
Retry-After forwarding remain open. No push, deployment, cloud resources,
6C-06B-3 or 6C-07 operations were performed.
