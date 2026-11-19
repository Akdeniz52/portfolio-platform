# Phase 6C-06B-2B — BFF client attribution

Base: `9790575`. Only this phase is authorized. Backend quotas and schema,
contact behavior, Identity/roles, CSRF and session-cookie policies are unchanged.

## Trust and request contract

`admin-client-attribution.ts` is server-only. Only login POST calls
`await headers()` (Next.js 16) and generates `X-Admin-Client: v1:<64 lowercase hex>`.
`adminFetch` continues constructing a fresh allowlisted header collection; caller
headers, raw IP and any supplied custom attribution are never forwarded to the
API. Existing gateway credentials remain necessary at the backend.

Ingress is explicit via server-only `ADMIN_CLIENT_INGRESS`:

- Absent/`unknown`: no attribution header; backend fixed 15/minute unknown quota.
- `vercel`: requires platform environment `VERCEL=1`, `VERCEL_ENV=production` and
  operator verification of the actual Vercel ingress path. Uses only the one
  `x-forwarded-for` address specified by that provider contract. No fallback to
  x-real-ip, CF headers, Vercel IDs, client cookies or arbitrary chain entries.
- `rehearsal`: exact origin `https://portfolio.example.invalid:55443`, no Vercel
  platform flag, and a proxy-generated HMAC proof for the canonical address.
  The guard independently verifies the proxy's container/config/identity and the
  live database marker. Merely setting an ingress mode or sending XFF cannot
  forge that proof. This mode is rejected by the production deployment preflight.

Invalid modes/platform configuration or missing/short/whitespace gateway secrets
fail closed; the BFF route returns its generic 503 contract. Missing, malformed,
multiple or unproved identities are rejected as identities and use the bounded
unknown quota. No rate limit is disabled. IP validation rejects lists, brackets,
ports, zones and malformed numeric addresses. IPv6 canonical spelling and
IPv4-mapped IPv6 normalize consistently with IPv4. HTTP Headers trims outer
whitespace before this module sees it; the raw parser itself rejects whitespace.

Attribution is HMAC-SHA256 over UTF-8
`portfolio:admin-login:client:v1\0` followed by the canonical IP. The existing
gateway key is the server-only HMAC key. No random per-request identifier or
window timestamp enters the digest, so the same IP/key maps consistently across
BFF instances and quota windows. Rehearsal proof uses a different purpose string,
`portfolio:rehearsal-ingress:v1\0`, and is consumed only by the BFF. Proof replay
would represent the same IP and requires disclosure of that private internal
proof; it is not a login credential. No proof/attribution/secret is logged by the
module or proxy. The proxy now reports only role, public host and scheme.

Same-IP/NAT users intentionally share a quota. IPv6 rotation, proxies hiding
multiple visitors, distributed attackers and compromised gateway credentials
remain limitations; HMAC does not establish a human identity. Backend in-memory
quotas reset on restart and are not shared across backend processes. Multiple
BFF instances share quotas only when their stable keys reach the same backend.
No Redis, migrations or paid services were added.

## Provider assumptions

Vercel documents replacing X-Forwarded-For to prevent spoofing. A proxy placed in
front of Vercel may hide the original visitor; custom trusted forwarding is an
Enterprise feature. We neither select an arbitrary chain element nor infer
trust from a header's existence. The production template enables `vercel` only
for actual verified Vercel Production. An owner must verify replacement of forged
headers and two independent networks before claiming real hosting fairness.
[Official Vercel request headers](https://vercel.com/docs/headers/request-headers#x-forwarded-for).

Environment flags are operator-controlled configuration, not cryptographic proof
of where a self-hosted process runs. Do not configure Vercel mode on an arbitrary
public Next.js server. This local run uses the separate authenticated rehearsal
contract; it does not validate Vercel, Render or Neon hosting. Direct contact API
proxy trust still requires the existing provider-specific release verification.

## Retry-After

Only session error responses with status 429 copy a validated integer string
from 1 through 60. No signs, fractions, dates, leading zeroes or lists are
accepted. Other upstream headers are not copied. The status, generic
`{ error: "rate-limit" }` body, private/no-store and existing security headers
are preserved. Successful login/cookie and logout semantics remain unchanged.

## Verification and cleanup

Local artifacts and credentials remain ignored under `.local`; no private
fixture values belong in Git. Commands use existing locked dependencies and
the local SDK; no new package, schema or cloud resource is introduced.

Tests before edits: existing BFF/security **38/38**. Final Node guard, target,
database-recovery helper, HTTPS identity, rate-probe and deployment environment
tests: **109/109**. They cover mocked/configuration checks, not real Docker proof.
Backend limiter/forwarded-proxy/contact validation: **42/42** (real ASP.NET
TestServer/limiters, including a real 61-second window transition; no PostgreSQL
fixture in this filtered run). TypeScript `npx tsc --noEmit` and `npm run lint`
passed. The production Next.js build independently generates and checks its
types in the isolated Linux container; the host next-env file is preserved.

One initial focused frontend run had **75 passed, 1 failed**: HTTP Headers trims
outer whitespace, so that test could not assert raw parser rejection through
Headers. The test was corrected to check the raw parser separately; identity
validation was not loosened. The subsequent full frontend suite passed.

The first real HTTPS attempt passed A's 15/minute throttling and spoofing checks.
The backend then returned **200** to B's correct credentials, but the new harness
expected a lowercase token while existing opaque session tokens may be uppercase
hex. That assertion was corrected to the existing case-insensitive contract,
and moved inside the cleanup try/finally. Parent cleanup had revoked its own
session but detected the remaining B session; no successful cleanup was claimed.
The HTTPS peers/keys were removed by the existing verified lifecycle. An ignored
recovery runner independently verified live Docker/database marker identity,
required exactly one random-email fixture user and its one remaining session,
then revoked that stored session and deleted only that user in a transaction.
Zero users/sessions were confirmed before guarded resource cleanup and a fresh
start. The complete HTTPS audit was repeated from a new disposable cluster.
Failed-run evidence is retained privately in `.local/phase6c06b2b-attempt1.log`.

The second attempt additionally passed B login/session/logout, NAT, unknown
attribution and invalid gateway checks. Its aggregate assertion failed with
401 instead of 429: it had inferred remaining aggregate permits across a window
renewal during earlier sequential guard checks. This was a measurement defect,
not evidence of a backend bypass. All fixture sessions/users were removed through
the normal runner and the verified peers/keys were cleaned. Resources were
guard-cleaned and recreated again. Evidence: ignored `phase6c06b2b-attempt2.log`.

The final aggregate measurement has a separate window. The auth runner captures
the before/after timestamps of the first gateway-valid login that creates the
aggregate limiter. The audit requires that interval to be under five seconds,
waits until one second after the next latest possible renewal, and requires the
60-request measurement to finish before the earliest subsequent renewal minus
a 250ms margin. Four new attributed
clients submit 15 empty JSON requests each (400 validation responses, no password
or account-lockout work); a fifth new client's request must receive 429. This
uses actual fixed-window renewal, without changing the API clock/counters or
restarting services. A timing uncertainty causes failure rather than a claim of
quota correctness. Earlier client/NAT/unknown tests are measured separately.

The third run reached the intended 60 validation responses and fresh-client 429,
but exceeded an initially conservative fixed 50-second harness deadline. That
run was not counted as successful. The final harness uses the captured
earliest/latest boundary calculation above rather than an arbitrary elapsed
threshold, prints measured elapsed time and remaining safety margin, and still
fails closed if it crosses the observed window. Normal fixture and peer cleanup
completed before another fresh-cluster run. Evidence: ignored attempt3 log.
Real invalid-gateway probes were reduced to three rotating assertions including
one missing gateway to avoid redundant request volume; fixed rejected-quota
exhaustion remains covered by backend tests. Quotas were never raised or reset.

## Final observed results

The final fresh-cluster run passed with **zero failures and zero skips**:

| Check | Result |
| --- | --- |
| Frontend full suite (after final independent-module/missing-secret regressions) | **159/159**, 15 files |
| Node rehearsal/deployment guard regressions | **109/109** |
| Backend limiter/proxy/contact, without DB fixture | **42/42** |
| Focused real PostgreSQL lockout/credentials/role/session/direct-login regressions | **7/7** |
| New real BFF/HTTPS rate audit | **7/7 groups**, **124** certificate-verified HTTPS client requests |
| Inherited real TLS/public/security/privacy checks | **30/30** |
| Inherited real authentication/session/CSRF checks | **8/8**, plus **2/2** fixture cleanup confirmations |
| Fresh PostgreSQL migration/recovery prerequisites | **25/25** |
| TypeScript, full ESLint and final changed-test lint | Passed |
| Release backend publish/runtime image and isolated Linux Next.js production build/start | Passed |

Counts are scoped, not one additive test total. The 124 requests count only the
new audit, including API unknown/gateway probes and B session read/logout; it
does not include readiness or inherited checks. The controlled source addresses
are real separate Linux loopback peers inside the verified proxy namespace,
**not independent internet networks**. NAT is simulated with alternating browser
agents on one observed source. Missing/unproved BFF identity fallback is unit
tested; the real HTTPS unknown-quota test targets the API directly with a valid
gateway and no attribution. Native internet IPv6 and provider ingress remain
unverified. Vercel-mode attribution is unit/configuration tested, not hosted.

Observed HTTP outcomes:

- A: 15 invalid-credential logins → 401; next → 429. Forged XFF chain, Vercel
  header, custom attribution and rehearsal proof variants remain 429. Safe
  Retry-After is present, no-store is preserved, no cookie is issued.
- B: while A is limited, correct disposable credentials → 200, session read →
  200, logout → 200 with persisted revocation. Fixture account failure count
  remains zero; absent-account quota probes do not lock B's administrator.
- Shared observed IP: two simulated browser agents share 15 permits, then 429.
- Unknown API identity: 15 invalid-credential permits → 401, next → 429.
- Three absent/incorrect gateway requests with varying purported client keys →
  403, no authentication. They do not consume the valid aggregate budget.
- Separate aligned aggregate window: four attributed clients each receive 15
  validation responses (400), then an unused fifth client receives 429. Actual
  elapsed **57,643ms**, with **836ms** remaining before the conservative next
  renewal deadline. Every POST still revalidates live Docker and PostgreSQL
  identity. This is guard-heavy test timing, not an application load benchmark.
- Contact: five invalid-body attempts → 400, sixth → 429. The login aggregate
  ceiling does not interfere with contact requests or session/logout endpoints.

The BFF uses its public HTTPS API origin through an inspected DNS override to the
proxy, with a container-only temporary CA. No TLS verification is disabled.
The proxy terminates TLS and uses the existing isolated HTTP upstream to the
verified backend container, matching the planned termination boundary. Existing
untrusted-CA/hostname negative tests passed. No host certificate store or firewall
change was made.

Normalization, mapped IPv4/IPv6 equivalence, deterministic cross-module HMAC,
missing/invalid configuration, malformed/list identities, proof spoofing and
Retry-After boundaries are covered by frontend tests. The actual gateway key,
private baseline contact values and fixture secrets are absent from served
HTML/RSC and **27** static JS/CSS/JSON artifacts. HMAC/raw-IP exclusion is also
checked by the module contract and tests; no generated identifier is logged.

## Cleanup and preserved work

Final B and parent sessions were revoked via the application, and the verified
fixture user was deleted. The recovery contact hash and administrator count
match their starting values. Captured HTTPS peers, temporary keys and source
snapshot were removed after identity/path checks. Guarded verify, cleanup and
preflight passed. The disposable database container, network and volume are
removed. The task image was removed only after exact saved-ID comparison and a
no-container-reference check; its resolved build directory was removed too.
Ports **55432, 55443 and 55444** are released.

Development PostgreSQL before/after fingerprints are identical. All three
development container IDs/states are unchanged and healthy. Six existing pending
Mersin/frontend files have identical hashes and remain outside this task commit:
`PortfolioSeeder.cs`, `PublicApiTests.cs`, frontend `next-env.d.ts`, public locale
`layout.tsx`, `globals.css`, and untracked `pointer-glow.tsx`.

Task files: frontend attribution module, admin-server, admin BFF route, production
environment validator, two frontend tests; Vercel placeholder template; deployment
environment tests; rehearsal guard dispatcher, HTTPS peer/proxy/harness/auth
helpers, HTTPS tests, new BFF-rate audit and README; this report (**17 files**).
No backend application or database schema changes belong to this task.

Exact task paths:

- `frontend/src/lib/admin-client-attribution.ts`
- `frontend/src/lib/admin-server.ts`
- `frontend/src/app/api/admin/[...path]/route.ts`
- `frontend/scripts/validate-deployment-env.mjs`
- `frontend/tests/admin-client-attribution.test.ts`
- `frontend/tests/admin-bff.test.ts`
- `deploy/vercel/.env.example`
- `scripts/test-deployment-env.mjs`
- `deploy/rehearsal/README.md`
- `deploy/rehearsal/guard.mjs`
- `deploy/rehearsal/https-auth.mjs`
- `deploy/rehearsal/https-identity.mjs`
- `deploy/rehearsal/https-proxy.mjs`
- `deploy/rehearsal/https-rehearsal.mjs`
- `deploy/rehearsal/https-rehearsal.test.mjs`
- `deploy/rehearsal/https-bff-rate.mjs`
- `docs/PHASE_6C_06B_2B_VERIFICATION.md`

Staged content was reviewed and scanned against known private contact/credential
values and secret patterns: **17 files, zero matches**. Generic test-only dummy
password/header values and guard command strings were manually reviewed.

Evidence: ignored `.local/phase6c06b2b-results.log`, frontend/backend/guard/type/
lint/build/publish/cleanup logs and before/after fingerprints. First-run recovery
and later failed attempts remain explicitly documented above. No prior successful
result is substituted for the final run.

**6C-06B-2B is complete for the verified local contract**, ready for separately
approved independent 6C-06B-3 review. Production fairness requires enabling and
verifying the actual ingress; default unknown mode still intentionally shares a
bounded quota. Provider behavior, NAT limitations, gateway rotation (which also
changes attribution keys), process resets and multi-backend shared state remain
release considerations. No cloud account access, push, deployment, 6C-06B-3 or
6C-07 work was performed.
