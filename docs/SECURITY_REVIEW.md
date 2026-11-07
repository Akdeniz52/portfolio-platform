# Phase 5B security and privacy review

Scope: local source review, disposable PostgreSQL integration tests, actual local HTTP requests and browser checks on 5 November 2026. This is a targeted review, not a complete penetration test or a certification. Phase 5C and deployment are outside this work.

## Findings

### S-01 — Medium: authenticated administration could be framed (fixed)

- Component: localized Next.js administration pages, including login.
- Cause: no `Content-Security-Policy: frame-ancestors` or `X-Frame-Options` response header.
- Evidence: before the change, both development and production login responses lacked these headers. In a real browser, a page on `http://localhost:3005` embedded the authenticated production dashboard on `http://localhost:3001/en/admin`, including its navigation and controls.
- Impact: UI redressing/clickjacking when an attacker can frame the application in a context where its session cookie is sent. This demonstrated **same-site, different-origin** case matters: SameSite=Strict is useful against cross-site framing but does not isolate different origins within one site. The attacker still needs the victim to interact; no cross-origin DOM read or credential theft was demonstrated.
- Fix: localized admin pages now return `frame-ancestors 'none'` and `X-Frame-Options: DENY`, including login and authentication redirects. Public rendering and Next.js script execution are unchanged.
- Regression: `scripts/test-security-http.mjs` checks both languages, login/protected routes and redirects; a real browser framing probe checks enforcement after rebuilding.
- Residual: these headers address framing, not all social engineering or all script injection. This is deliberately not a full script-source CSP.

### S-02 — Low: MIME sniffing protection absent (fixed)

- Component: frontend pages/assets/BFF responses and ASP.NET API responses.
- Cause/evidence: actual pre-change HTTP responses lacked `X-Content-Type-Options`.
- Impact: missing browser defense in depth; no exploitable MIME confusion or file upload path was demonstrated.
- Fix: Next.js response configuration and API middleware add `X-Content-Type-Options: nosniff`; existing content types remain intact. The API uses `OnStarting` so exception handling cannot clear the final header.
- Regression: real HTTP checks of public HTML/API and admin responses; full rendering/build/privacy regression. An added assertion initially reproduced the missing header on database-outage 503 responses; the same test now passes with `OnStarting`.
- Residual: uploaded or externally hosted files still require their own safe media type and privacy review.

### S-03 — Low: shared/process-local request throttling (retained constraint)

- Component: login (15 requests/minute per peer IP), contact (5/minute), and Identity lockout (5 failed attempts/15 minutes).
- Cause: the API deliberately uses the socket peer address and does not trust arbitrary forwarded headers. BFF login requests therefore share its API-facing address. Fixed-window limiter state is process-local.
- Impact: users behind the same peer can affect each other's availability; process restart/multiple instances affect throttle scope. This is not an authentication bypass. Persistent per-account Identity lockout remains effective.
- Evidence: middleware configuration and integration limiter/lockout regressions; spoofed forwarded headers do not bypass the gateway requirement.
- Action: documented rather than blindly trusting `X-Forwarded-For` or adding paid infrastructure. Deployment-specific proxy trust and ingress controls require Phase 6 review before public launch.
- Residual: distributed abuse resistance is not certified by local tests; the current free-tier architecture does not require an added paid service.

### S-04 — Informational: intermittent development HMR restart trigger unresolved

The mechanism and inconclusive cache experiment are recorded in `PHASE_5_VERIFICATION.md`. Phase 5B compares development and local production before browser security testing. A stable interval/rebuild is not a permanent fix. No speculative Next.js dependency/cache change is included in this phase.

## Authentication and authorization assessment

- ASP.NET Core Identity hashes/verifies passwords; minimum length 14, six unique characters and default character-class requirements. No plaintext password or default administrator is seeded. CLI provisioning validates input, uses Identity and a transaction, refuses existing accounts and does not log credentials.
- Sessions are random 256-bit opaque tokens. Only SHA-256 token hashes, expiry, user relation and security stamp are stored. Absolute lifetime is eight hours. Validation checks expiry, security stamp, account lockout and current Administrator membership. No JWT signing/encryption key or ephemeral Data Protection key is used for this session format; DB-backed sessions survive API host recreation.
- BFF login requires exact configured Origin, JSON and the custom request header. Only the server adds the gateway secret; direct API login without it is forbidden. Protected backend endpoints independently validate bearer sessions/roles. A stolen valid bearer token remains a bearer credential; the gateway is not a second factor on every API operation.
- HTTPS origin configuration selects the `__Host-portfolio-admin` cookie, Secure/HttpOnly/SameSite=Strict, Path=/, no Domain. Loopback HTTP intentionally uses a different non-Secure development cookie. No token is returned in BFF login JSON or stored in browser JavaScript storage.
- Login replaces the presented previous session; independent sessions remain independent. Logout invalidates only the intended token. If the backend is unreachable, logout clears the browser cookie but reports that server revocation is unconfirmed; the old token may remain valid until revocation/expiry.
- Unknown email, wrong password, lockout and missing role return generic login errors. Tests check response equivalence; constant-time account-enumeration resistance is **not** claimed. No public registration/account lookup endpoint exists.

Protected backend inventory (46 method/path combinations): seven collections (`projects`, `project-categories`, `experiences`, `education`, `skills`, `skill-categories`, `social-links`) each expose list, get, create, update, delete; dashboard GET; profile/settings GET+PUT; messages list/get/PATCH/DELETE; session GET+DELETE. All are under the Administrator policy. The expanded integration matrix exercises every combination anonymously, with a removed role, with an expired token and after revocation (184 denials). Anonymous/expired/revoked return 401; authenticated non-admin returns 403.

BFF protected inventory covers those content routes, session GET and cache refresh POST (46 combinations); logout intentionally also clears an invalid/missing local cookie. BFF unit tests exercise every protected combination for missing, expired and non-admin sessions (138 denials), asserting no content proxy/cache invalidation after rejection. Login/logout have separate tests. Mocked BFF unit tests are distinguished from the real HTTP runner.

## CSRF, inputs, output and privacy

- Mutations require exact Origin, `X-Admin-Request: 1`, JSON and acceptable Fetch Metadata. Cross-site/missing/null/lookalike origin, missing custom header and non-JSON requests are rejected before backend access. Cache refresh is a fixed allowlisted operation after role verification, not a user-selected path/tag invalidator.
- BFF route/resource/UUID/query allowlists and fixed internal base URL prevent arbitrary proxy destinations. Safe redirects are fixed localized login/dashboard paths. Backend CORS allows only explicit configured origins, GET/POST and Content-Type, without credentials. CORS is not treated as backend authorization.
- Explicit input DTOs disallow unmapped fields inside content/settings contracts and prevent identity/private-field mass assignment. EF Core parameterizes data queries; raw seed SQL is a constant advisory-lock statement, not concatenated user input. Query pagination/filter/slug validation rejects injection-shaped filters.
- Contact, login and admin requests have server body limits; BFF additionally bounds the actual streamed body. Contact fields, DTO lengths, arrays, dates and URLs are validated. Errors use generic ProblemDetails/validation messages without supplied credential values, stack traces or connection strings.
- Contact HTML-shaped text is stored as data in a disposable database; the inbox and public text render through React escaping. Regression tests assert hostile text creates no script/image/event-handler nodes. There is no `dangerouslySetInnerHTML`, raw HTML renderer or user-driven SQL execution in reviewed source.
- URL validation rejects unsafe schemes, user-info and private contact patterns; social links use exact HTTPS host/profile-path allowlists. External images use `unoptimized` Next Image; reviewed content paths do not server-fetch arbitrary administrator URLs. Fixed BFF destinations remain the SSRF boundary. This does not certify third-party asset contents.
- Public DTOs exclude owner email/phone and message sender data, enforce publication/category publication, and expose only four approved settings. EN/TR API, HTML, metadata, RSC/hydration and public assets/bundles are scanned against the ignored private-value baseline. Sender details remain admin-only; tests never print inbox bodies. Contact form + LinkedIn remain direct contact methods; GitHub is technical.
- Pattern checks are not a general data-loss-prevention system. Actual PDF/image/external asset contents still need the existing administrator review requirement before publication.

## Configuration, logging and infrastructure

Server-only gateway/database variables have no `NEXT_PUBLIC_` exposure; only the public API URL is intentionally public. Private env/test fixtures/backups are ignored; Docker contexts exclude env files and build outputs. Staged-content checks compare known local secrets/private values without printing them. EF sensitive-data logging and HTTP request-body logging are not enabled; custom exception logs use error type and trace ID.

Compose binds ports to loopback and keeps PostgreSQL in its existing named volume. These are explicitly development images (SDK/dev server, not production-hardened images). No production Docker/proxy/hosting configuration is activated. HTTPS termination/HSTS, production origins, trusted proxy addresses, runtime secret settings and hosting log retention remain manual Phase 6 concerns. Existing DB-backed auth and bounded PostgreSQL pooling introduce no new paid service and preserve the planned Vercel/Render/Neon architecture; actual hosting compatibility is not remotely exercised.

## Executed verification and preservation

Historical Phase 5A results are not counted as new passes. All backend test mutations used fixture-owned random `portfolio_tests_*` databases; real HTTP/browser tests used the reserved `.invalid` temporary administrator and made no successful portfolio/message content writes. A fresh ignored backup (`phase5b-before.dump`, 48,659 bytes, catalog verified) and table fingerprints were captured first. The temporary administrator and its sessions were removed; its old credentials returned 401. **Every table fingerprint matches the baseline**, including all three historical messages, identity tables and both migration records. The original `abdullah-portfolio_postgres_data` volume and earlier backups remain. No schema migration or data reset was run on the portfolio database.

| Check executed | Result | Scope / limitation |
| --- | --- | --- |
| Backend Release tests | 122 passed, 0 failed/skipped | Real PostgreSQL fixture databases + ASP.NET TestServer HTTP pipeline; includes 184 denial cases in four matrix tests |
| Frontend Vitest | 100 passed, 10 files | Includes mocked BFF/session tests and DOM rendering tests, not 100 browser E2E cases |
| Expanded real HTTP security runner | 246/246 on port 3001; 246/246 on port 3000 | Production-mode Next and Docker development Next respectively; both target the real local Kestrel API in Development environment |
| Existing auth HTTP runner | 14/14 | Real BFF login/read/cache refresh/logout/replay |
| HTTPS cookie configuration | 8/8 | Actual production Next response with HTTPS `ADMIN_APP_ORIGIN` emits Secure/HttpOnly/Strict/host-only cookie. Transport is loopback HTTP, **not** an end-to-end TLS browser test |
| Real login abuse scenarios | 3/3 | Five wrong passwords lock only the disposable account; correct password then denied, generic unknown-account response, 429 after repeated login attempts |
| Public production HTTP/privacy | 13/13 | EN/TR API/SSR/RSC/hydration/metadata/assets/private-value scan |
| Docker connectivity/privacy | 10/10 | Existing smoke/privacy suites |
| Generated secrets/log scan | 34 static assets + 3 sampled runtime logs clean | Known gateway/database/fixture secrets absent; not an unlimited historical log audit |
| TypeScript, ESLint, production Next build | Passed | No dependency upgrades |
| Backend Release build | Passed, 0 warnings/errors | Final source |
| Docker | 3/3 healthy | Local API/frontend images rebuilt; PostgreSQL volume unchanged |

One intermediate final-test attempt had 46 setup failures while Docker image building competed for resources: PostgreSQL logged cancellation of three fixture `CREATE DATABASE` statements. These three database names were checked and none remained. After the build finished, the unchanged timeout/test configuration passed **122/122** sequentially. No test was weakened or skipped. Vitest also emits its existing JSDOM document-navigation limitation; actual login/logout/redirect behavior was separately exercised in the real browser.

Real browser evidence:

- Before/after authenticated same-site cross-origin framing: dashboard visible before, frame content blocked after; normal top-level dashboard still accessible after rebuild. Ignored screenshot: `.local/phase5b-frame-blocked.png`.
- Production login, protected dashboard and session survival across API recreation, logout, and direct protected-project navigation after logout (login returned) passed.
- Development login, protected projects and logout passed. A 390px viewport was verified at 375 CSS content pixels (scrollbar excluded), with no horizontal overflow; tablet login measured 768px with no overflow. This is targeted auth verification, not a repeat of every Phase 5A responsive scenario.
- Final development/production public form probe ran **17:34:53–17:36:59 UTC**. Both unsent name values remained unchanged; development had one HMR connection, no error logs, and production no error logs. Earlier authenticated checks also remained usable. The initial email-field stability probe was inconclusive because sensitive field values are redacted by the browser tool; it is not counted as evidence. No reload loop was reproduced in this review. The intermittent development trigger remains unresolved, and local production showed no corresponding loop.

Phase 5B acceptance is met for the requested local review, fixes and verification, with the documented operational/TLS/hosting limits above. No Critical/High defect or authentication/authorization/CSRF bypass was confirmed in the tested scope. This is not a claim that no vulnerability exists. Phase 5C can be considered only after explicit owner approval. No hosting resource, Git remote, push, deployment workflow or production migration was created or changed.

Modified files: `backend/src/Portfolio.Api/Program.cs`, `backend/tests/Portfolio.Tests/AdminTests.cs`, `backend/tests/Portfolio.Tests/PublicApiTests.cs`, `frontend/next.config.ts`, `frontend/tests/admin-bff.test.ts`, `frontend/tests/security-rendering.test.tsx`, `scripts/test-security-http.mjs`, `scripts/test-login-abuse-http.mjs`, `docs/SECURITY_REVIEW.md`, `docs/PHASE_5_VERIFICATION.md`. Local evidence/credentials/backups remain ignored. Commit identity stays repository-local and uses the approved GitHub noreply address; the final response records the resulting commit hash and working-tree state.

## Phase 5E dependency review — 7 November 2026

Executed npm audit (all dependencies and omit=dev), npm outdated, npm ls --all, targeted npm ls/minimatch and registry metadata queries. Current results: **8 moderate development findings, 0 production findings**; no high/critical npm findings. This is an audit result, not a universal guarantee. No package or lockfile was changed.

All eight findings share [GHSA-g3hv-75wg-m249 / CVE-2026-118764](https://github.com/advisories/GHSA-g3hv-75wg-m249), glob preprocessing amplification in minimatch >=7.0.0 <11.0.1 with optimizationLevel >=2. Patched version: 11.0.1. Each affected audit entry is listed separately below; they are not eight independent CVEs.

| Audit entry | Installed version | Dependency path / propagation |
| --- | --- | --- |
| eslint-config-next | 16.4.3 | Direct dev dependency → typescript-eslint |
| typescript-eslint | 8.71.2 | eslint-config-next → parser/plugin/estree/utils |
| @typescript-eslint/eslint-plugin | 8.71.2 | typescript-eslint → parser/type-utils/utils |
| @typescript-eslint/parser | 8.71.2 | typescript-eslint → typescript-estree |
| @typescript-eslint/type-utils | 8.71.2 | eslint-plugin → typescript-estree/utils |
| @typescript-eslint/utils | 8.71.2 | typescript-eslint/plugin → typescript-estree |
| @typescript-eslint/typescript-estree | 8.71.2 | parser/utils → minimatch |
| minimatch | 10.2.6 | typescript-estree; vulnerable leaf |

Reachability assessment: installed typescript-estree calls minimatch for configured allowDefaultProject patterns with `{dot:true}`, without optimizationLevel >=2. This project does not configure allowDefaultProject or accept public user glob patterns into lint. No production request path to this vulnerable development call was identified. Risk remains when processing untrusted repository/tool configuration or if upstream usage changes; do not run untrusted configurations with secrets. Other ESLint plugin paths resolve minimatch 3.1.5, outside this advisory's affected range.

Compatibility decision: registry reports typescript-estree 8.72.1 still requires minimatch ^10.2.2; eslint-config-next 16.4.5 still uses typescript-eslint ^8.56.0. npm's suggested eslint-config-next 15.5.29 downgrade is incompatible with the chosen Next 16 alignment. A forced minimatch 11 override crosses the parent's declared major range. Neither is a verified compatible fix, so no force/downgrade/override was applied. Track an upstream compatible release, then rerun audit, lint, types, tests and build. Outdated framework/UI packages alone are not evidence requiring unrelated upgrades.

Executed .NET SDK `list ... package --vulnerable --include-transitive --format json` and `--outdated --include-transitive`: all five solution projects were inspected; no vulnerabilities reported by NuGet. Outdated results include Microsoft 10.0.12 packages with 10.0.14 available and unrelated transitive major updates. No target framework/dependency changes were justified by a reported vulnerability; net10.0 and the Phase 5D mapper optimization are preserved. This does not certify every package's support lifecycle. Raw audit/version/tree outputs remain ignored under `.local/phase5e-*`.

Current public rendering includes Phase 5C's deliberately escaped JSON-LD script; the older Phase 5B observation of no dangerouslySetInnerHTML is historical. The serializer escapes `<` and line separators, uses explicit public fields and has hostile-input tests. Generic HTML remains React-escaped. See SEO.md and the Phase 5E regression table for current evidence.

Browser testing stopped when Computer Use could not establish the Windows Chrome URL safely. No alternate browser/CLI automation was used to circumvent that decision. Firefox/WebKit, remaining manual accessibility and Lighthouse remain unverified. Deployment preparation readiness is conditional; no deployment permission is implied.

## Historical Phase 5B closeout and references

Closeout resumed on 6 November 2026 after automatic approval review could not complete the local commit because of a usage limit. The targeted frontend security/privacy suite was rerun: **43/43 passed**. Docker remained 3/3 healthy and every table fingerprint matched. No temporary listeners remained on ports 3001/3002/3005. The last two HTTP-script edits only prevented assertion failures from printing private input/response values; both scripts passed syntax checks. The full HTTP/browser results above were executed on 5 November and were not rerun during that closeout. No application code changed after those checks.

The header design follows the [OWASP clickjacking defense guidance](https://cheatsheetseries.owasp.org/cheatsheets/Clickjacking_Defense_Cheat_Sheet.html) and [HTTP header guidance](https://cheatsheetseries.owasp.org/cheatsheets/HTTP_Headers_Cheat_Sheet.html). Implementation uses the installed Next.js 16.4.3 `headers` documentation; no framework upgrade was made.
