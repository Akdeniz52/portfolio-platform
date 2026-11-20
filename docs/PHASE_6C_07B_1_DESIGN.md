# Phase 6C-07B-1 — publication-safe cache design

Status: **design only**, based on `8ec95df` and the real evidence in
[6C-07A](PHASE_6C_07A_INVESTIGATION.md). The High finding remains open.
No application changes, database operations or rehearsal executions belong to
this task. Proposed implementation requires separate 6C-07B-2 approval.

## 1. Decision and security invariant

**Recommend A: request-time rendering and fresh, uncached backend project data,
with fail-closed errors.** Retain 300-second caching only for independently safe,
non-project data. No shared cache service, schema migration or direct frontend
database access is needed. Availability is subordinate to publication safety.

Let A be acknowledgement of a committed backend unpublication. Until another
authorized publication, a public request initiated after A must not receive the
withdrawn project's content, identifiers/links, metadata, JSON-LD or sitemap
location from any server/CDN cache. Apply to both locales, home previews,
pagination/filter results, details, HTML, streamed fragments, RSC/prefetch,
public API responses and HTTP HEAD/conditional variants. A category's withdrawal
also hides its projects because the backend's visibility predicate includes it.
An exact requested slug echoed as RSC routing state is caller-supplied transport
context, not evidence of a database disclosure; allowlist only that context in
tests, never a project card, content-derived link, canonical/OG or sitemap entry.

**Temporal limitation, not a silent relaxation:** a response already being
computed/streamed from a database snapshot taken before the commit can arrive
after A. Neither no-store nor a final publication check can revoke bytes already
sent. If “subsequent responses” includes all such overlapping requests, this
architecture cannot guarantee that literal invariant. It would require a
separately reviewed read/write admission and drain protocol across every origin
and edge, and still cannot recall network/browser bytes. Do not claim that
stronger property. Concurrency tests must distinguish requests begun before and
after A; approval must acknowledge this boundary before implementation acceptance.

Already downloaded HTML, Router Cache, back/forward history, saved copies,
screenshots and search-engine indexes are not fresh server responses. No server
change can remotely erase them. External image/repository/demo URLs previously
published also cannot be revoked by this portfolio; new responses must stop
emitting them. The strict contract starts only when all serving origins use the
remediated version and old shared-cache entries are no longer reachable.

## 2. Exact cause and cache-layer disposition

`frontend/src/lib/api.ts` wraps even `fetch(cache: 'no-store')` in
`unstable_cache(..., {revalidate:300})`. The wrapper persists successful project
DTOs. `admin-revalidation.ts` expires tags and locale layouts on the executing
Next process. In installed Next **16.4.3**, the default filesystem handler stores
tag expiry in a process-local Map, while FETCH data survives on disk. An outage
after unpublication prevents replacement with fresh empty results/404. Restart
loses expiry state, so dynamic lists can reuse the old published DTO. 07A observed
withdrawn cards in both complete response bodies, including hidden streamed HTML.

Separately, home/detail catch API failures and render successful unavailable HTML
under `revalidate=300`; ISR caches that HTML until regeneration. Sitemap's uncaught
no-store fetch exception produces runtime 500. These are distinct defects.

| Layer inspected | Current behavior | Required design |
|---|---|---|
| Backend / PostgreSQL | `PortfolioReader.VisibleProjects()` checks project **and category** `IsPublished`; no result/output cache found. Admin save awaits transaction commit. | Keep authoritative reads against the same primary database; add explicit no-store headers to project list/detail responses, including errors. No replica or stale proxy substitution. |
| Application/Data Cache | `getProjects` / `getProject` share the 300-second wrapper with other resources. | Separate fresh project readers entirely outside `unstable_cache`; no cached positive value, 404, publication boolean or SWR fallback. Request-local React deduplication is allowed. |
| Full Route Cache / ISR | Home/detail generated on first request; listing is dynamic but still uses cached DTOs. | All project-bearing routes dynamic, including home, metadata and RSC; no cached final project HTML or regeneration fallback. Dynamic HTML alone is insufficient. |
| Build prerender | Empty static params; 07A found no locale HTML before first request. | Remove home/detail ISR/static-generation declarations; builds must remain independent of API availability and must not enumerate projects. |
| Invalidation | `revalidateTag('portfolio',{expire:0})` plus EN/TR layout paths. | Retain as freshness optimization for safe cached content; never a publication authorization mechanism. |
| Sitemap | Dynamic metadata function; no-store API pagination; uncaught exceptions. | Explicit `/sitemap.xml` Route Handler with controlled status/headers and all-or-nothing fresh URL generation. |
| Browser Router Cache | Navigation/prefetch can reuse already received RSC. | Do not promise remote removal; all subsequent network responses use fresh readers. Test network fetches separately from browser reuse. |
| HTTP/CDN | 07A home/detail used `s-maxage=300, stale-while-revalidate=31535700`; direct project API has no explicit no-store policy. | Private/no-store on sensitive responses, no positive shared TTL or stale-if-error; verify effective headers rather than trusting config alone. |

Cache Components is **off**; do not introduce `use cache` or cache-life profiles.
Use `await connection()` outside cached functions to establish request-time
rendering. The installed implementation interrupts legacy prerendering; the
`unstable_cache` implementation can still cache explicitly safe data. Avoid a
blanket `fetchCache='force-no-store'`, which bypasses that cache too. Verify this
separation in production tests; do not infer it from mocks. The documented
request-time boundary is consistent with this choice. [Next connection](https://nextjs.org/docs/app/api-reference/functions/connection).
Metadata must establish the same boundary itself (or through the fresh reader);
do not rely on parent layout execution ordering. Keep all such calls outside
the safe-content `unstable_cache` callbacks.

## 3. Alternatives

| Criterion | A — dynamic + authoritative no-store (recommended) | B — durable shared revocation/version state | C — stronger targeted invalidation |
|---|---|---|---|
| Security | Fresh filtered DTO per request; failure releases no old project data. Subject to temporal/edge conditions above. | Can work only if every response validates against strongly consistent shared state; atomically commit withdrawal/version with content. Local copies/TTL or async delivery are insufficient. | Not sufficient: deletion on one instance, shorter TTL and revalidation acknowledgements cannot prove global withdrawal. |
| API outage | Hide project-bearing response; no stale success. | Must fail closed if authority cannot be checked. API-independent availability would require another reliable authority. | Stale data risks returning; cannot meet the invariant. |
| Restart / instances | New and existing remediated instances all read the same primary API; no invalidation synchronization required. | Shared state survives; all instances need fencing/version-aware cache access, including final HTML/CDN. | Local markers disappear; shared CDN invalidation propagation remains a gap. |
| Cold starts / performance | Every request may wait for API/DB; higher TTFB and more origin traffic. Safe-content cache still helps. | Extra lookup per request unless content and authority combined; larger content may benefit from caching. | Fast cached reads, but security remains unproven. |
| Neon / queries | More public reads; reuse existing backend Npgsql pool, no new frontend connections. | Existing PostgreSQL could hold version/revocation state, but adds queries and possibly schema/transaction changes; a separate state endpoint alone is a check/use race. | Fewer reads, but stronger purge retries/state coordination can add operations without meeting the guarantee. |
| SEO | Fresh SSR metadata; outages reduce crawl availability; no resurrected draft URLs. | Similar if every metadata/sitemap consumer participates. | Stale titles/URLs possible. |
| Operations / free tier | Simplest, no paid dependency; higher usage and cold-start errors, no uptime/$0 guarantee. | Durable cache handler, epochs/tombstones, CDN admission and recovery increase complexity; avoid Redis/paid services here. | Simple locally; proving global atomic invalidation is not simple and unsupported by current evidence. |

B is unnecessary for this portfolio now: a fresh full DTO from existing endpoints
avoids a separate visibility check followed by use of cached content. Revisit B
only with measured traffic/cost pressure and a formal consistency design. C remains
an optimization, not the selected security boundary.

## 4. Proposed request and outage behavior

1. Begin public rendering at request time. `getProjects` / `getProject` issue
   bounded, no-store requests to the existing trusted backend origin. Keep locale,
   slug, page/category validation, timeout/cancellation and public DTO restrictions.
2. Backend queries current published rows from the primary. No backend JSON/body
   contract change is required; response cache policy changes are necessary.
3. Use the same request-local project result for detail body and metadata where
   arguments match. Alternate-language metadata uses the same fresh policy.
   Titles, descriptions, cards, JSON-LD, OG/Twitter and project alternates must
   never fall back to previously cached project fields.
4. A genuine detail 404 means not-found; a genuine empty list is a successful
   empty list. Timeout, malformed response and backend 5xx mean unavailable,
   **not** 404, an empty project collection, or an old successful response.
5. Keep safe profile/experience/education/skill/social/settings values in the
   explicit 300-second cache. Do not cache project data indirectly in a combined
   homepage DTO, layout or metadata result. Manually authored non-project text
   is not automatically scrubbed for references to project names; any resource
   needing immediate confidentiality withdrawal must join the fresh-read policy.
6. Recovery needs no invalidation/rebuild/restart: the next new request attempts
   the authoritative read again. Retain contact form, LinkedIn-only public contact
   channels, admin authentication/CSRF and private email/phone filtering unchanged.

### HTTP status and streaming boundary

For API and sitemap failures, use explicit non-cacheable error responses. For
App Router pages, stop converting required project-fetch exceptions into ordinary
successful JSX. Use the existing sanitized error boundary and aim for 500 on
full-document errors before headers start; 404 remains reserved for authoritative
absence. An `error.tsx` component cannot set 503. Remove/move the project loading
boundary so it does not precede the required publication read, and evaluate
blocking metadata (`htmlLimitedBots: /.*/`) to avoid early HTML header commitment.
That setting increases TTFB and affects all metadata consumers; production proof
is a required small implementation gate, not a guaranteed result of this design.

RSC/HTML that has already begun streaming can retain HTTP 200 with a framework
error payload. It must contain no cached/withdrawn project and remain no-store;
do not count this as successful content. If full-document failure still commits
200, stop the status-code portion for review rather than inventing a 503 API for
Server Components. Guaranteeing 503 for every streamed page would need a separate
pre-header response/buffering design; a health probe in Proxy is not sufficient
because the content fetch can fail after the probe. [Next streaming/status behavior](https://nextjs.org/docs/app/api-reference/file-conventions/loading),
[metadata streaming controls](https://nextjs.org/docs/app/api-reference/functions/generate-metadata).

### Header contract

HTML/RSC (including errors/not-found), project API JSON and sitemap must carry
`Cache-Control: private, no-cache, no-store, max-age=0, must-revalidate` (equivalent
no-store backend directives acceptable). Set `CDN-Cache-Control: no-store` and
`Vercel-CDN-Cache-Control: no-store` on the scoped frontend surfaces; no shared
TTL, stale-while-revalidate or stale-if-error. Preserve Next's RSC Vary behavior.
Cover HEAD, queries, filters, locale routes, redirects and bot user agents; an old
ETag must not produce 304 that authorizes reuse of withdrawn content. Static
JS/CSS/fonts keep their normal immutable caching.

Next can determine response headers at runtime, so `next.config.ts` is not proof
of the emitted Cache-Control. Verify origin and edge responses. Vercel gives its
CDN-specific header priority and may consume it before delivery; absence at the
browser is not proof it was unset. [Vercel header precedence](https://vercel.com/docs/caching/cache-control-headers).

## 5. Sitemap decision

Replace `src/app/sitemap.ts` with `src/app/sitemap.xml/route.ts`, preserving the
URL used by `robots.ts`. A Route Handler controls Response status and headers.
Collect EN/TR published pages with fresh no-store reads; validate configured
origin, pagination completion, slugs and XML-escape output. Emit XML only after
all reads succeed. Keep existing public static URLs on successful generation.

On dependency failure return **503**, `Retry-After: 60` (a proposed retry hint,
not an uptime promise), no-store headers and a generic non-XML error body with
zero project locations. Never return 200 empty/static-only XML as an outage
substitute, never return partially accumulated locations, and never serve a
last-known-good project sitemap. A real empty published database still returns
a valid 200 sitemap with the static public pages. Invalid server configuration
is a controlled 500 with sanitized logging; no internal origin/exception in the
body. Next successful request regenerates without waiting 300 seconds.
[Route Handler response support](https://nextjs.org/docs/app/api-reference/file-conventions/route).

## 6. Exact implementation surface (future work)

Paths below are relative to the repository; new paths are proposals only.

| File | Required change / constraint |
|---|---|
| `frontend/src/lib/api.ts` | Split fresh project reads from safe 300-second reads; retain request-local deduplication, distinguish 404 from dependency failure. No separate cached publication flag. |
| `frontend/src/app/(public)/[lang]/page.tsx` | Request-time boundary; remove `revalidate=300` and `generateStaticParams`; required fresh project previews, no `optional(getProjects(...))` success conversion. |
| `frontend/src/app/(public)/[lang]/projects/page.tsx` | Fresh paginated list **and** category baseline; no stale derived category/link data; distinguish failure from empty. |
| `frontend/src/app/(public)/[lang]/projects/[slug]/page.tsx` | Remove ISR/static declarations; body, metadata and alternate locale all use fresh policy; retain valid not-found handling, propagate other failures. |
| `frontend/src/app/(public)/[lang]/layout.tsx` | Public request-time boundary before rendering; retain safe-data cache and all existing visual changes. This file overlaps user WIP: edit only the required lines after approval. |
| `frontend/src/app/(public)/[lang]/projects/loading.tsx`, `[lang]/error.tsx` | Relocate/remove early loading boundary as needed for status proof; retain localized sanitized retry UI, never output exception details. |
| `frontend/next.config.ts` | Scoped no-store CDN headers; metadata-stream blocking only with the documented performance/status validation. Do not enable Cache Components. |
| `frontend/src/app/sitemap.ts` -> `frontend/src/app/sitemap.xml/route.ts` (new) | Replace metadata route with controlled XML/503 handler. `robots.ts` URL remains unchanged. |
| `frontend/src/lib/admin-revalidation.ts`, `frontend/src/app/api/admin/[...path]/route.ts` | Keep authenticated freshness refresh and accurate `saved:true, refreshed:false` reporting when refresh throws; correct comments implying global security. `refreshed:true` means the local call completed, not a global purge guarantee. Preserve failed-save semantics. |
| `backend/src/Portfolio.Api/Controllers/PublicContentController.cs`, `Program.cs` | Narrow no-store policy for `/api/projects` and descendants (including error responses/HEAD); use response-start handling if needed. No DTO, auth or database-schema change. |
| `frontend/src/lib/seo.ts` | Audit callers; helpers need no change if they receive only fresh project values. |
| `frontend/tests/api.test.ts`, `seo-routes.test.ts`, `admin-bff.test.ts`, `security-rendering.test.tsx` | Update expectations for fresh projects, safe TTL retention, explicit sitemap errors, metadata/privacy and refresh failure. |
| `backend/tests/Portfolio.Tests/PublicationCacheTests.cs` (new) | Focused published/category/unpublished + response-header tests; avoid editing the pending `PublicApiTests.cs`. |
| `deploy/rehearsal/https-cache-investigation.mjs`, tests, `https-rehearsal.mjs`, `https-identity.mjs`, `guard.mjs` | Regression assertions, controlled failure/concurrency and second runtime support only where necessary. Preserve independent identities and fail-closed cleanup. |

No reason to modify seed/migrations, authentication design, rate limits, CSS or
pointer effects. Other six-file WIP must remain unstaged. Any overlapping layout
hunk must be separated/reviewed explicitly before its implementation commit.

## 7. Performance and hosting tradeoffs

With current readers, home preview costs one project API call (count + items);
listing normally costs two calls (requested page and 50-item category baseline),
each count + items. Detail currently checks two locales and uses EF split queries.
Sitemap makes one listing call per locale/page of 50. These are code-derived
estimates, not measured budgets; query/latency counts must be recorded in 07B-2.
React request deduplication avoids identical body/metadata calls; do not add a
cross-request cache or retry storm. Prefetch traffic also consumes origin work.

Use the existing backend Npgsql pool (documented max 10/min 0), scoped DbContexts
and primary Neon endpoint; no new per-visitor DB pool or frontend Neon credentials.
If backend replicas are added, total connection capacity scales with their pools.
Neon's pooled endpoint has transaction/session restrictions; switching connection
strategy is not part of this fix. [Neon connection pooling](https://neon.com/docs/connect/connection-pooling).

Render Free can sleep and take roughly a minute to resume, exceeding the existing
12-second public timeout. Expect fail-closed responses until it is ready; no
keep-alive job or silently increased timeout is proposed. No guaranteed free-tier
availability or cost ceiling is claimed. [Render Free limits](https://render.com/docs/free).

Local tests cannot prove Vercel adapter output, edge caching/header precedence in
every region, deployment skew, old deployment aliases, or platform-wide purge.
Owner-only rollout requirements: remove access to vulnerable old versions and
purge/retire old CDN HTML/RSC/sitemap/API responses before claiming the invariant;
new no-store headers cannot recall an old cached object that bypasses the origin.
Future hosted checks must sample HTML/RSC/HEAD and bot responses from multiple
regions. This phase performs no cloud operations or deployment.

## 8. Concrete regression design

Use synthetic records only, current Docker/PG identity guards before every
mutation/lifecycle operation, loopback HTTPS and private test CA. Snapshot dev
fingerprints and six WIP hashes; revoke fixture sessions and clean only identified
resources afterwards. Do not weaken a guard to add a second frontend: extend its
role/ID/port manifest and negative tests first, or use separately initialized
guarded sequential runtimes and report that parallel behavior remains unverified.

| Test | Required observation |
|---|---|
| Baseline discrimination | Existing 07A defect sequence must fail on `8ec95df`; existing `securityCheck:false` output is evidence, not a passing regression. Add a hard assertion in the remediation runner. Existing archived run supplies baseline evidence; no need to rerun it in this design phase. |
| Publish / warm | EN/TR home, paginated/filtered lists, detail HTML/RSC, OG/Twitter/JSON-LD and sitemap include the synthetic project; capture headers, ETags and complete bodies. |
| Unpublish | Wait for committed mutation acknowledgement; subsequent new requests exclude title, summary, description, ID/link/image/metadata markers. API/detail absence is authoritative; listings contain no withdrawn card. |
| Outage before first reread | Unpublish warmed data, stop API immediately **before** a 404/empty list can refresh cache; all responses exclude withdrawn data. Sitemap 503 contains no locations. |
| Outage after reread | First confirm 404/empty list, then stop API. Same confidentiality result; no positive or negative persistent project-cache dependency. |
| Restart / dirty cache | Restart frontend with same corrected build and intact runtime files while API is still offline, then again after recovery. Seed/retain legacy project cache artifacts without replacing corrected compiled server code. New responses never consult old project payloads. |
| Recovery / republish | Restore API without rebuilding/flushing. First completed new request reflects unpublished state; next authorized republish restores all public surfaces immediately. |
| Warm/cold and 300 seconds | Repeat with cold runtime/build-time API outage and warm safe caches. Check immediately and beyond 300 seconds: no successful unavailable HTML artifact or project FETCH entry; safe profile/experience cache still uses 300 seconds. |
| Concurrent reads/writes | Issue bounded parallel requests around the commit barrier; tag requests started after acknowledgement separately. Only those are subject to the post-commit assertion; record overlapping requests rather than hiding them. Include republish and category withdrawal. |
| Two runtimes | Warm A/B independently against the verified DB; send admin mutation only through A; request B before/after restart/outage. Both must refuse old data without shared tag memory. Test independent cold B as well. |
| Metadata / streaming / headers | Scan **whole** HTML, hidden segments, scripts, decoded RSC and SEO tags; no main-only check. Cover normal/bot UA, prefetch, HEAD, query variants and old If-None-Match. Assert no shared TTL/304 reuse of withdrawn content. |
| Invalidation failure | Inject a guarded rehearsal-only refresh failure after committed save; response accurately says saved true/refreshed false, and all new public reads remain safe. Separate negative: failed save must never claim saved true. No production skip flag. |
| Sitemap partial failures | Fail page 2 or TR after earlier successful pages; bounded 503 with no partial XML/old locations; distinguish healthy empty dataset; safe 500 on invalid server config. |
| Unavailable-page status | Test full-document error before streaming, RSC error envelope and recovery. Verify 404 vs outage and effective no-store. If pre-header status cannot be established, record the gap and stop that portion for review. |
| Existing protections | Relevant auth/CSRF/anonymous refresh, session/inbox no-store, private email/phone scan, contact/LinkedIn, security headers and guard-negative suites remain passing. |

Use actual `next build`/`next start`, PostgreSQL and HTTPS for acceptance, not
TestServer/Vitest cache mocks. Small mocks verify loader/header/error branches;
real timing/artifact/API-request evidence verifies cache behavior. Keep TLS and
proxy deadlines distinct as established in 07A. Do not rerun unrelated expensive
suites without a changed dependency or failure.

## 9. Small 6C-07B-2 implementation tasks

| ID | Focus / deliverable | Dependency |
|---|---|---|
| 2A | Fresh project loaders + API no-store policy; focused unit/backend tests; preserve safe TTL. | Approval of this design and invariant boundary |
| 2B | Request-time HTML/RSC/metadata, scoped headers, pre-header status/streaming proof. Stop for review if the proposed Next status handling does not work. | 2A |
| 2C | Explicit sitemap XML/503 handler; error/empty/pagination regression tests. | 2A |
| 2D | Preserve and verify truthful mutation/invalidation responses; guard-safe concurrent/second-runtime harness support. | 2A–2C |
| 2E | Run the real regression matrix; collect old-vs-new evidence, latency/query counts, cleanup/dev integrity, scoped local commits and report. | 2D |

Each fits a focused session; first inspect only listed files and the previous
task's results. Commit meaningful verified milestones locally; do not stage
overlapping user work. No push/deployment is authorized by this plan.

## 10. Objective acceptance and open boundaries

- Zero withdrawn-data markers in any new post-ack public response until republish,
  including restart/outage/second-runtime cases; current 07A failure is converted
  to an enforced passing regression. No acceptance while either locale leaks.
- No persistent project DTO/publication flag/HTML/RSC cache use; fresh backend
  primary reads and effective no-store headers proven, while safe 300-second
  cache behavior is retained and measured.
- Sitemap has controlled 200/503/500 semantics, no partial/stale URLs and automatic
  next-request recovery. No outage disguised as a successful empty sitemap.
- Full-document status proof and streaming exceptions are explicitly reported;
  no assertion that an error component guarantees 503. An unmet status gate
  remains open rather than being counted as complete.
- Refresh failure is reported accurately and cannot restore project disclosure;
  existing auth/CSRF/privacy/contact behavior and dev-data fingerprints pass.
- Hosted edge transition/old deployment removal and pre-commit in-flight responses
  remain explicit limits. Local tests do not establish a universal Vercel guarantee
  or eliminate the stricter all-in-flight-response gap in section 1.

## 11. Verification of this design-only task

Reviewed actual source, 07A measurements/report and installed Next 16.4.3 code;
consulted official API/provider documentation (current docs describe 16.4.6, so
installed-version behavior still requires the proposed tests). Only this decision
document is created. Checks are documentation/path/diff review, staged secret scan
and preservation of the six WIP file hashes. **No build, tests, Docker rehearsal,
migrations, database access/write, cloud resources or application edits executed.**
Historical 07A test results are not claimed as new validation of this design.
Stop before 6C-07B-2. The confirmed High defect is not fixed by this document.
