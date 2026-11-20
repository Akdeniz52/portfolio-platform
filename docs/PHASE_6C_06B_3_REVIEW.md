# Phase 6C-06B-3 — independent rate-limit security review

Scope: current Browser → Next.js BFF → ASP.NET Core login boundary, based on
`1b29b1b`, with two focused corrections. This is not a complete penetration test,
provider verification, release acceptance or Phase 6C-07 execution.

## Findings

### R1 — Medium, login rejection still performed session database work (fixed)

- Component: `backend/src/Portfolio.Api/Program.cs` middleware order.
- Reproduction: the new `LoginPreAuthenticationTests` runs the real application
  pipeline against independently verified disposable PostgreSQL. Sixteen login
  POSTs without gateway credentials, carrying a syntactically valid fake bearer
  token, produced **16 session SELECTs**, including the request returning 429.
  A positive-control session GET proves that the EF interceptor observes queries.
- Cause: authentication ran before gateway validation and the rate limiter.
- Impact: an unauthenticated caller could keep performing session database
  lookups on rejected login requests. No successful login, record disclosure or
  unauthorized mutation was demonstrated. This is an availability defect.
- Minimal fix: move the existing limiter and login validation before
  authentication/authorization, after routing, forwarding, headers and CORS.
  Existing policies depend on gateway/IP metadata, never on `User`. All admitted
  requests still authenticate and authorize normally; no role/session/gateway
  contract is replaced. Future user-dependent policies must reconsider this order.
- Regression: those 16 rejected requests now cause **zero** session SELECTs;
  malformed attribution also causes zero. Fifteen admitted unknown-client
  requests still authenticate; the subsequent 429 performs no extra query.
  Existing admin, lockout, authorization, privacy and contact tests are rerun.

### R2 — Low, build preflight accepted a runtime-invalid gateway key (fixed)

- Component: `frontend/scripts/validate-deployment-env.mjs`.
- Reproduction: the validator loaded from `1b29b1b` accepted a sufficiently long
  key with surrounding whitespace; the BFF runtime rejects that configuration.
  The current validator rejects it, with values redacted in the evidence.
- Cause/impact: preflight trimmed only to check length, allowing a deployment
  configuration that makes login unavailable. No authentication bypass.
- Minimal fix: require exact trim equality, matching the existing runtime rule.
  Tests include leading/trailing space and surrounding tab/newline.

No Critical or High vulnerability was confirmed in this focused review.

## Trust and privacy assessment

| Boundary | Conclusion |
|---|---|
| Browser → BFF | Incoming attribution/gateway headers are never copied to the backend. Fresh server headers are built; only session POST adds gateway and generated attribution. CSRF runs before forwarding. |
| Local proxy → BFF | Actual socket peer, exact rehearsal origin, domain-separated keyed proof and independently verified Docker configuration. Caller forwarding/proof headers are overwritten. Production preflight rejects rehearsal mode. |
| Vercel → BFF | Explicit `vercel` mode plus production platform flags; these are trusted deployment configuration, **not cryptographic attestation**. Correct platform ingress is an external assumption. Default unknown remains bounded. |
| BFF → backend | TLS for the real local rehearsal. Constant-time gateway validation precedes attribution parsing/partition selection. Backend accepts a strict versioned lowercase 64-hex payload only after gateway success. |
| Direct API | Invalid/missing/duplicated gateway has one fixed rejection partition; malformed attribution has another. Neither creates arbitrary client partitions or spends the valid aggregate allowance. Other protected APIs still require a user session and administrator role. |
| Identity | HMAC-SHA256 with exact purpose string and canonical IP. No double hashing. IPv4-mapped equivalents and equivalent IPv6 spellings share identity. Different IPv6 addresses remain distinct; this is not a subnet limiter. |
| Keys/logs | Server-only gateway key also keys purpose-separated HMACs. Identical keys across BFF instances give stable partitions. Rotation changes identifiers and requires coordinated gateway rollout; mismatch denies login. No raw IP, actual HMAC, session or gateway secret is included in this report. |
| Retry-After | Only integer seconds 1–60 on session 429 are forwarded; arbitrary upstream fields, malformed values and request-supplied Retry-After cannot select the response value. Responses remain private/no-store. |

## Quota semantics and retained limitations

- Client and unknown: 15/minute each; aggregate: 60/minute; contact: 5/minute.
  The chain acquires the client budget first, so client-rejected requests do not
  spend aggregate permits. An aggregate rejection conservatively retains the
  already acquired fixed-window client permit. Queue length is zero.
- **Informational:** counters are in-memory, per backend process. Restart clears
  quotas; multiple instances have independent quotas. Stable BFF HMACs do not
  make backend counters distributed. No restart/recovery test was added here;
  source ownership and prior lifecycle evidence are distinguished from live tests.
- **Informational:** shared NAT shares a client quota; legitimate IPv6 address
  rotation can change per-client identity. Aggregate limits remain. Fixed windows
  can permit bursts on both sides of a boundary; they are not rolling windows.
  Equivalent IPv6 normalization and key rotation are unit-tested; actual IPv6
  network ingress and a multi-instance deployment were not exercised. The prior
  2B two-browser NAT test remains applicable to unchanged attribution code;
  this review adds a simultaneous same-peer burst rather than repeating that test.
- **Informational / availability tradeoff:** enough independent callers can
  consume all 60 aggregate permits and temporarily deny legitimate login. The
  real aggregate test demonstrates this. No quota/architecture change is made.
  Any change needs separate approval and a bounded abuse/fairness design.
- Login throttling does not protect every HTTP endpoint, network resource, or
  all session GETs from denial of service. It is not comprehensive DDoS defense.

## Provider assumptions requiring owner verification

Vercel documents forwarding-header overwrite and an Enterprise Trusted Proxy
exception. This review does not assume that environment flags alone establish
the actual request path. Before enabling attribution, the owner must verify the
deployed custom and platform hostnames, rewrites/middleware, any upstream proxy
or Enterprise trust setting, and forged/duplicate headers on the actual service.
Use bounded unknown mode until that deployment-specific check passes.
[Vercel request-header documentation](https://vercel.com/docs/headers/request-headers).

Render ingress identities/contact forwarding, single-instance topology, secrets
and production logging remain unverified. No cloud accounts or services were
accessed. Only public documentation was read. Microsoft's documented chain and
per-instance behavior agrees with the source review and local framework tests.
[ASP.NET Core rate limiting](https://learn.microsoft.com/en-us/aspnet/core/performance/rate-limit?view=aspnetcore-10.0).

## Verification evidence

- Initial focused frontend baseline: **78/78**; after new independent header,
  normalization, purpose-separation and rotation checks: **81/81**. These are
  unit/BFF mocks, not real Vercel or backend calls.
- Backend focused regression: **117/117**, zero failed/skipped. Includes actual
  ASP.NET limiters/TestServer concurrency and 61-second window renewal, plus
  real disposable PostgreSQL authentication/role/lockout/privacy/draft/contact
  tests. The R1 query-count regression first failed as expected (16 instead of
  zero), then passed after the middleware correction. This is real PostgreSQL
  evidence through the in-process application, not an HTTPS SQL trace.
- Guard/config/transport suite: **115/115**. Docker identity negatives in this
  suite use mocked inspections. After the audit-only logout correction, focused
  transport/HTTPS guard tests passed **43/43** again.
- TypeScript, focused ESLint, backend Release publish and the disposable backend
  image build passed. A sandboxed publish attempt initially produced no build
  result; the authorized local build succeeded. No result is inferred from that
  first attempt.

### Incomplete first live attempt and harness correction

The first live run passed four new negative/concurrent groups, then failed during
second-session logout; parent cleanup correctly reported a remaining session.
It is **not** counted as a successful rehearsal. HTTPS peers and temporary keys
were removed by the existing verified harness. The remaining database was
independently reinspected; a transactional recovery required exactly one random
fixture administrator and exactly one session belonging to it before removing
only those two records. Zero users/sessions remained. Guarded cleanup removed
that disposable database environment before a fresh run.

The new audit's DELETE client omitted body framing. A separate loopback-only
HTTP reproduction returned 400 without Content-Length and delivered the JSON
body successfully with it. The audit now supplies the same explicit length as
the established auth harness; no application authentication control was changed
for this test failure. Initial loopback access was denied by the execution
sandbox; the authorized localhost-only reproduction succeeded without firewall
or system trust changes. Failures and recovery remain in ignored local evidence.

### Final real HTTPS run — passed

Seven new groups, **152 certificate-verified HTTPS requests**, zero skipped:

| Scenario | Observed result |
|---|---|
| 16 concurrent missing/invalid/duplicated gateways, rotating apparent identities and fake bearer | 15 × 403, 1 × 429 |
| 16 concurrent empty/uppercase/duplicated/combined attributions with valid gateway | 15 × 400, 1 × 429 |
| 16 concurrent unknown-client attempts with forged forwarding | 15 × 400, 1 × 429 |
| 20 simultaneous same-peer BFF requests with forged duplicate attribution/forwarding/proof and request Retry-After | 15 × 400, 5 × 429; valid server Retry-After and no-store |
| Independent legitimate client after that burst | Login 200, current session 200, logout 200/revoked; account failure count zero |
| 75 concurrent BFF requests across five peers, aligned to the observed real aggregate renewal | 60 × 400 (admitted to model validation), 15 × 429 |
| Six concurrent empty contact submissions | 5 × 400, 1 × 429; no message inserted |

The counters were not reset or the API restarted for these measurements. JSON
validation responses deliberately avoid password work and account mutations in
quota bursts. Socket peers are controlled loopback clients inside the verified
proxy, not independent public networks. Real HTTPS tests prove the local
forwarding contract; they do not prove Vercel's live ingress behavior.

The parent harness additionally passed **8/8** actual authentication/CSRF/session
checks, **30/30** HTTPS/public/security-header checks, **25/25** fresh disposable
database migration/recovery checks, and scanned **27** static client artifacts
plus served HTML/RSC for secrets/private values. Both disposable sessions were
revoked through the application; the fixture administrator was removed.

## Cleanup, files and readiness

Guarded verify → cleanup → preflight passed. Only the positively identified
rehearsal container/network/volume, HTTPS peers, temporary keys/source snapshot
and exact saved-ID task image/build directory were removed. Ports 55432, 55443
and 55444 are released. Development PostgreSQL before/after content fingerprints
match; all three development container IDs/states match and are healthy. The
pause/resume spanned a development-service uptime change; this is not a claim of
uninterrupted uptime. No development lifecycle operation was issued by this task.

All six unrelated Mersin/frontend files retain their original hashes and remain
uncommitted: seeder, PublicApiTests, next-env, public locale layout, globals.css
and pointer-glow. No secrets, private environment files or backups are staged.
The staged 14-file diff was reviewed and scanned: zero known-private-value or
secret-pattern matches. Synthetic test keys and guard command strings flagged
for manual review contain no actual credentials.

Task files (14):

- `backend/src/Portfolio.Api/Program.cs`
- `backend/tests/Portfolio.Tests/LoginPreAuthenticationTests.cs`
- `frontend/scripts/validate-deployment-env.mjs`
- `frontend/tests/admin-client-attribution.test.ts`
- `scripts/test-deployment-env.mjs`
- `deploy/rehearsal/guard.mjs`
- `deploy/rehearsal/https-auth.mjs`
- `deploy/rehearsal/https-rehearsal.mjs`
- `deploy/rehearsal/https-rehearsal.test.mjs`
- `deploy/rehearsal/rate-probe.mjs`
- `deploy/rehearsal/rate-probe.test.mjs`
- `deploy/rehearsal/https-rate-review.mjs`
- `deploy/rehearsal/README.md`
- `docs/PHASE_6C_06B_3_REVIEW.md`

Evidence is retained in ignored `.local/phase6c06b3-*` logs: initial R1 failure,
fixed regression, old/new preflight reproduction, frontend/backend/guard checks,
first incomplete HTTPS attempt, DELETE framing reproduction, successful final
HTTPS run, cleanup and before/after fingerprints. Syntax-only `node --check`
was interrupted after stalling; successful imports and actual execution, not
that interrupted command, establish the audit modules' executable validity.

**6C-06B-3 complete for the local reviewed contract.** Ready for separately
approved Phase 6C-07; it has not started. Provider ingress, scaling and logging
verification remain owner release prerequisites. No push, deployment, cloud
resource action or final release acceptance was performed.
