# Phase 6C-06A — proxy-aware rate-limit audit

Scope: evidence gathering against local disposable production runtimes, based on
`05c46bc`. No application policy, authentication, proxy trust, firewall or system
certificate store changes. No cloud access, push or deployment. 6C-06B/07 are not
started. This is a focused audit, not a complete penetration test.

## Actual security model

| Entry point | Policy / key | Limit |
| --- | --- | --- |
| API `POST /api/admin/session` | `admin-login`, effective `RemoteIpAddress.ToString()` or `unknown` | 15 per fixed minute |
| API `POST /api/contact` | `contact`, same key formula, separate policy | 5 per fixed minute |
| BFF `POST /api/admin/session` | Forwards to API with gateway; no separate BFF limiter | API policy applies to backend connection peer |

Both policies are process-local, auto-replenishing, queue length zero. Rejection
is 429 with no-store and Retry-After. Validation failures consume permits too.
Gateway validation is inside the login action, after rate limiting. Identity
independently locks an account after five incorrect passwords for 15 minutes.
Other administrator endpoints are authorized but do not use these two policies.
Contact UI calls the public API directly; login UI calls the BFF.

Source: `backend/src/Portfolio.Api/Program.cs`, `ForwardedProxyConfiguration.cs`,
`Controllers/AdminSessionController.cs`, `Controllers/ContactController.cs`,
`frontend/src/lib/admin-server.ts`, `frontend/src/lib/contact.ts`,
`frontend/src/app/api/admin/[...path]/route.ts` and `deploy/rehearsal/https-proxy.mjs`.

Middleware order: explicitly configured forwarded headers → exception/status
handling → routing/security response headers → CORS → authentication →
authorization → rate limiter → controllers. The configured trust accepts exactly
the inspected proxy container IP and `api.example.invalid`; default loopback and
network trust are removed, then exact KnownProxies entries are added. No settings
means forwarding disabled; incomplete/broad settings and automatic forwarding
are rejected. Three headers (For/Proto/Host) require symmetry; only the rightmost
single hop is consumed. Unknown peers retain their socket identity. The proxy
discards incoming forwarding/original/real-IP headers, writes the actual socket
client, and requires an exact public Host.

`IPAddress.ToString()` canonicalizes parsed IPv6; the proxy strips IPv4-mapped
prefixes on its own socket addresses. Native external IPv6 connectivity and
IPv4-versus-mapped-IPv6 equivalence through arbitrary hosting chains are not
established by this audit. NAT users can legitimately share an IP bucket.

## Method and evidence boundaries

The existing guard independently verifies container IDs, image/config/labels,
network, volume and the connected PostgreSQL disposable marker. Each new probe
revalidates these before POST. Targets are captured verified peers, not supplied
metadata or a configurable URL. TLS uses an ephemeral CA with normal hostname
and chain validation, without modifying host trust. Public temporary bindings
remain loopback-only 55443/55444; PostgreSQL is 55432.

TLS clients use distinct Linux `127.0.0.x` source sockets inside the proxy's
network namespace. The proxy forwards those observed socket addresses. These
are controlled local clients, **not two independent internet networks**. Separate
HTTP probes executed inside the trusted proxy deliberately supply chains, while
probes from the frontend use a genuinely different, untrusted Docker socket.
The latter are internal HTTP tests, not HTTPS evidence. No diagnostic endpoint
or identity-override header was added to the application or public proxy.

Effective identity is inferred from differential permit exhaustion plus source
review; existing .NET middleware tests directly assert RemoteIpAddress. Every
bucket group has a sub-55-second timing assertion. The main harness additionally
checks the actual HTTPS scheme in backend logs and rejection of forwarding from
the different container. Random credentials/tokens/private data stay out of this
report and Git.

## Observed results and findings

| Scenario | Actual result | Classification |
| --- | --- | --- |
| Direct contact, TLS client A | Five invalid bodies → 400; sixth → 429 with Retry-After/no-store; six forged header variants still 429 | Expected |
| Direct contact, TLS client B | Valid message → 201 while A is limited; honeypot and invalid body → 400, no additional rows | Expected; separate partitions |
| Trusted internal chain | Changing left entries, constant rightmost client: five 400 then 429; single rightmost identity still 429; different rightmost identity 400 | Expected one-hop trust |
| Malformed trusted forwarding | Invalid IP consumes socket bucket; unequal counts and disallowed host cannot escape exhausted socket bucket | Expected fail-closed forwarding |
| Controlled IPv6 identity | Five 400 then expanded equivalent spelling 429; different IPv6 address 400 | Expected canonicalization |
| Untrusted frontend socket | Rotating supplied IPs: five 400 then 429 | Expected; ignores untrusted forwarding |
| Direct TLS login | 15 unknown-user attempts → 401; 16th → 429; forged chain/host still 429; second TLS peer → 401 | Expected; separate partitions |
| Disposable account lockout | Five bad passwords → 401; stored lockout approximately 15 minutes; correct password from different IP → 401 | Expected account-wide lockout |
| Full BFF login | 15 unknown-user attempts → 401, then 429; different TLS peer with valid fixture credentials → 429; manipulated headers still 429 | **Confirmed availability/fairness defect, Medium** |
| BFF throttle response | 429 preserved, Retry-After absent | **Confirmed response-contract/usability defect, Low** |
| Existing authenticated session after login throttle | Dashboard → 200; unknown-user flood did not increment legitimate account failure count | Expected; scope is new login availability |

**Medium finding — shared BFF login partition.** Reproduction: run guarded
`https-rate-tests`; `127.0.0.40` exhausts login through the frontend TLS listener,
then `127.0.0.41` submits the correct disposable credentials and receives 429.
The proxy observes different clients, but `adminFetch` forwards only content
type, gateway and optional session authorization to the internal API. The API
sees the frontend connection IP. Therefore all visitors through that frontend
instance share its login budget. An unauthenticated caller capable of sending
the documented same-origin request headers can consume the budget with absent
accounts without learning an administrator password. Account lockout and
authentication remain enforced; no unauthorized login or data access was found.
The severity here reflects denial of new logins, not confidentiality loss.

Safe proposed solution and regressions are below. This local finding also
applies conceptually when a BFF's outgoing requests share a peer, but the actual
Vercel→Render path must be measured before choosing a trust contract. Multiple
BFF egress peers may produce several shared buckets; that is not reliable
per-visitor isolation.

**Low finding — missing Retry-After.** The API's 429 carries a numeric remaining
window, while the BFF builds a new JSON response using fixed private headers and
does not copy it. The final measured legitimate-client 429 had no Retry-After.
This removes useful retry guidance and can encourage repeated failed attempts.
Proposed minimal correction: preserve a validated bounded retry delay on 429,
with a regression checking the API→BFF response contract. No authentication or
limiter redesign is needed for this separate response change. Hosting must not
strip that header; the application remains responsible for no-store. Avoid
relaying arbitrary upstream headers wholesale.

**Configuration risks, not established vulnerabilities:** unknown ingress
identity collapses traffic to socket buckets; longer/asymmetric provider chains
may not match this one-hop contract; in-memory counters are per process. No
external spoofing bypass or critical vulnerability was confirmed. Real internet
clients, Render ingress, native IPv6 sockets, multi-instance budgets and load/
resource exhaustion remain unverified. The harness asserts the observed shared
bucket as evidence: a passing audit does **not** mean fairness is acceptable.

## Executed checks

Final run: **0 assertion failures, 0 skipped tests**.

- Node guard/config/transport tests: **104/104** (mocks, pure configuration and
  negative command-dispatch checks; not live Docker proof).
- .NET `ForwardedProxyTests|ContactValidationTests`: **28/28** (in-process
  middleware and validation, not live network clients).
- New live rate-limit audit: **9/9 groups**, **59 certificate-verified HTTPS
  requests** and **29 isolated internal HTTP probes**. These request counts cover
  the new audit callback only, not readiness or inherited checks.
- Existing real production HTTPS/public/security/privacy checks: **30/30**;
  real authentication/CSRF/session checks: **8/8**, plus **2/2** auth fixture
  cleanup confirmations. **27** static artifacts were privacy-scanned, with
  additional served HTML/JS/RSC checks.
- Fresh isolated PostgreSQL migration/recovery prerequisites: **25/25**.
- Local Release publish and offline runtime-image build passed; the actual
  isolated Linux Next.js production build/start passed. No production logic was
  changed to obtain these results.

Commands: `node --test --test-reporter=tap deploy/rehearsal/guard.test.mjs
deploy/rehearsal/test-targets.test.mjs deploy/rehearsal/database-recovery.test.mjs
deploy/rehearsal/https-rehearsal.test.mjs deploy/rehearsal/rate-probe.test.mjs
scripts/test-deployment-env.mjs`; local .NET test command with `--no-restore`
and the filter above; `node deploy/rehearsal/guard.mjs https-rate-tests` with
`REHEARSAL_PROJECT=portfolio-6c-rehearsal` and the existing local Docker executable.
Ignored sanitized evidence: `.local/phase6c06a-results.log`,
`phase6c06a-tests.log`, `phase6c06a-dotnet-tests.log`, publish/build logs and
before/after fingerprints. Initial sandboxed .NET commands did not produce a
test result; the successful local permission-reviewed executions are counted.

## Hosting assumptions and proposed 6C-06B scope

The exact-peer model is compatible in principle with an established trusted
ingress. **Render compatibility is not verified.** Provider socket identity,
address changes, header replacement, header counts and the actual hop chain must
be established by the owner before configuring trust. Current one-hop/symmetric
settings may ignore missing/unequal headers or select an intermediate proxy in
a longer chain. Do not fix this by trusting all addresses, guessing ranges or
blindly choosing the leftmost X-Forwarded-For value.

Render describes Cloudflare/load-balancer forwarding and application-level
throttling responsibility; it also recommends shared limiter state when running
multiple instances. These are platform statements, not evidence about this
application's deployed path. [Render edge protection](https://render.com/articles/how-render-handles-ddos-attacks).
Published outbound ranges describe egress and are shared across regional
services; they do not establish the immediate inbound trusted peer.
[Render outbound addresses](https://render.com/docs/outbound-ip-addresses).
ASP.NET documents deriving RemoteIpAddress from configured forwarding trust and
processing chains from the right. [Microsoft proxy guidance](https://learn.microsoft.com/en-us/aspnet/core/host-and-deploy/proxy-load-balancer?view=aspnetcore-10.0).

Recommended separate approval scope: define an authenticated BFF-to-API client
identity contract or enforce the per-client login budget at the BFF after a
verified ingress boundary; retain gateway, account lockout, CSRF and bounded
aggregate protection. A custom identity header alone is insufficient on a public
API: reject unauthenticated/forged assertions and separate them from direct
contact traffic. Review rather than silently implement any significant auth
architecture change. Propagate a validated Retry-After value through the BFF.

Regressions needed: two independent clients through the full BFF path; one
blocked client must not consume the other's allocation; forged/missing identity
must not produce arbitrary buckets; direct API and gateway negatives; expired
and locked accounts; secure cookie/CSRF/privacy; valid contact and honeypot;
provider chain/IPv6; bounded abuse despite multiple BFF/backend instances.
Tradeoffs: IP budgets still affect NAT users and IPv6 address rotation, account
lockout can deny a known user, and shared state adds availability/operational
cost. Process-local counters do not provide a cross-instance budget; restart
and scale-out limiter behavior are outside this phase's measured scope.

Historical 6B guide passages predate the explicit proxy settings added in 04B;
the current source and this report define the audited model.

## Cleanup, preservation and completion

The runner removed the exact random-email contact fixture, restored only the
verified disposable user's prior unlocked state, revoked its session through
application logout, and removed that user. The original recovery contact hash
and administrator count matched their starting values. HTTPS peers were stopped
and removed by captured IDs after reinspection; temporary keys/source snapshot
were removed using the existing path guards.

Guarded `verify`, `cleanup`, `preflight` all passed. The disposable database
container, network and volume are removed. The task-created image was removed
only after its exact saved image ID matched and no containers referenced it;
its temporary build directory was also checked and removed. Ports **55432,
55443, 55444** are released. Development PostgreSQL fingerprints and all three
development container IDs/states are unchanged; all three services are healthy.
The six pre-existing Mersin/frontend file hashes are unchanged.

Task files: README, command wiring, auth/harness callback wiring and HTTPS
dispatcher tests under `deploy/rehearsal/`; new `https-rate.mjs`,
`rate-probe.mjs`, `rate-probe.test.mjs`; this report. No backend or frontend
application file belongs to this task's commit. Unrelated pending files remain:
`PortfolioSeeder.cs`, `PublicApiTests.cs`, frontend `next-env.d.ts`, public locale
`layout.tsx`, `globals.css`, and untracked `pointer-glow.tsx`.

**6C-06A is complete as an audit, with the Medium fairness and Low response
findings left open.** A focused 6C-06B proposal is ready for owner approval;
production readiness is not granted. No remediation or 6C-07 work was performed.
