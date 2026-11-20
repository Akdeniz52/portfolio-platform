# Phase 6C-07A — production cache/outage investigation

Baseline: `5f89a08`. Investigation only: production application source, database
schema and cache durations are unchanged. Results below concern local Next.js
16.4.3 production processes and independently verified disposable resources.
They are not Vercel distributed-cache evidence or final release acceptance.

**Outcome:** unavailable HTML recovers through request-triggered 300-second ISR;
the sitemap's runtime fetch exception explains its outage 500. Separately,
**one High release blocker is confirmed**: withdrawn project cards reappear in
EN/TR listing payloads after invalidation, an API outage, and frontend restart.
No production fix is included; publication-cache durability needs separate review.

## Architecture inspected

Cache Components is not enabled in `frontend/next.config.ts`. The relevant model
is route-segment configuration plus `unstable_cache`, rather than `use cache`
and cache-life profiles. The build's effective configuration is also recorded.

| Layer | Actual implementation |
|---|---|
| API | Public endpoints project only published records and exclude private contacts. |
| Backend fetch | `frontend/src/lib/api.ts` performs `fetch(cache: no-store)`, with a 12-second timeout, inside `unstable_cache`. |
| Application/Data Cache | `unstable_cache` persists parsed successes and null 404 tombstones for 300 seconds. Tags: portfolio, locale, resource+locale. Non-success responses throw; no unavailable HTML is stored in this callback. |
| Request deduplication | React `cache()` wraps public loaders for a render; this is distinct from persistent data and route caches. |
| Full Route Cache | Home and project detail export `revalidate=300`, `generateStaticParams()=[]`. Empty static params means these locale/project pages are first generated at runtime, not explicitly enumerated during build. |
| Dynamic listing | Project listing consumes `searchParams`; its data can be cached independently of final HTML. |
| Error rendering | Home/layout call `optional()` and convert loader errors to null; detail catches non-404 errors and returns an unavailable component. Rendering succeeds with ordinary fallback HTML. |
| Sitemap | `force-dynamic`; fresh no-store published project listing in both languages, independent of `api.ts` cache. Fetch/non-OK exceptions escape the metadata function. |
| Admin invalidation | Authenticated, CSRF-protected BFF mutations invoke `revalidateTag('portfolio', {expire:0})`, then `/en` and `/tr` layout revalidation. Inbox writes do not purge public caches. |
| Client/CDN | This investigation uses fresh HTTP requests, not browser navigation caches; no external CDN is involved. |

Inspecting `X-Nextjs-Cache` alone is insufficient. The harness also records public
HTML artifact hashes/mtimes, fetch-cache kind/status/revalidate/tags, effective
build configuration, build ID hash and backend public-request counts. It never
serializes cache bodies, full fetch URLs, secrets or administrator data into
these measurements. Next's own cache diagnostics are enabled only in the
disposable frontend environment.

Cache-entry `status:200` is the `unstable_cache` serialization wrapper, not proof
that the original API request returned 200: its null 404 tombstone also has that
wrapper status. `bodyNull`, direct API responses and visible output are recorded
separately. Synthetic revision/project booleans identify successful values
without logging cache contents.

The installed `unstable-cache.js` returns cached data when valid; for stale data,
it recomputes, waits when the consumer will persist a server cache, and catches
revalidation errors to retain the stale success. A cold callback rejection does
not reach `cacheNewResult`. Installed `file-system-cache.js` marks expired tags
in the process-local tags manifest; persisted cache data and invalidation state
must not be assumed to have identical durability.

## Measurement protocol

Two primary builds, with matching build/runtime origins, production mode and
cache configuration (temporary credentials/certificates are fresh per run):

1. **Cold:** actual API container stopped before `next build`; production
   frontend starts, public routes are first requested offline, then API recovers.
2. **Warm:** API healthy during build, stopped before the first public request.
   After measuring natural recovery, successful content is cached and the API
   is stopped again for more than 300 seconds. A synthetic profile revision in
   the isolated database distinguishes old cached content from new API content.

Both primary measurements sample both locale homes, listings, details and sitemap
at recovery +0, +5, +30, +120, +290, +305, +310, +330 and +360 seconds. Timings
are actual elapsed milliseconds and UTC timestamps, not simulated clocks.
No invalidation, cache removal, frontend restart or rebuild occurs during a
primary recovery measurement. A same-build process restart is tested afterwards.

The first cold attempt was interrupted after its +120-second samples. On resume,
its runner no longer existed and all three HTTPS peers were stopped; the several
hour observation gap is **not** counted as recovery evidence. Resource/image/
project labels, peer IDs and connected PostgreSQL marker were independently
revalidated before removing those stopped disposable peers. The abandoned empty
lifecycle lock was removed only after confirming no guard process was running.

The original offline build was recovered from that verified frontend container.
Only the copied runtime cache directories were removed **before a new primary
measurement**; the archived build ID hash must match before reuse. No development
build is used. This avoids an unnecessary third build. The fresh runtime has
new disposable resources and certificates; the incomplete measurements/logs are
retained separately. All six pre-existing source fingerprints still match.

The first attempt to start the recovered build lacked `/work/node_modules`:
the normal startup copies dependencies only when BUILD_ID is absent. This
test-harness-only startup failure was recorded, its peers/keys were cleaned,
and reuse now copies dependencies from the same lockfile-verified image before
starting. No recovery result is claimed for that failed startup.

Early diagnostics initially looked only under `server/app`. Source inspection
showed that this Next version stores runtime response artifacts under
`server/route-cache`; the completed runs inspect that directory too. An empty
early HTML-artifact list is not treated as evidence that Full Route Cache was
empty. The corrected diagnostic script passed its syntax/read-only checks.

The warm run then performs real authenticated BFF publication/unpublication,
EN/TR and RSC reads, sitemap checks, outage immediately after invalidation,
restart persistence, and private inbox/CSRF negatives. Only synthetic fixture
records are changed. Any exposed unpublished content is recorded as a failed
security observation rather than silently counted as a pass.

## Confirmed cold-run results (A, D, E)

The API-offline production build succeeded. Before the first public request,
there were **zero public HTML artifacts, zero Data Cache entries and zero public
API requests**. Thus build-time prerendered unavailable HTML is not the cause in
this configuration. After the first offline requests there were four unavailable
HTML artifacts (EN/TR home and detail), but still zero Data Cache entries.
The dynamic listings also returned unavailable HTML, without route-cache entries.

API recovery anchor: `2026-11-20T16:12:26.44Z`. Measurements below are elapsed
from that anchor, not from individual cache-entry creation times.

| Route | First STALE/unavailable response | First observed fresh response |
|---|---:|---:|
| `/en` | 290.821 s | 305.828 s |
| `/tr` | 290.950 s | 305.941 s |
| `/en/projects/rehearsal-project` | 290.905 s | 305.907 s |
| `/tr/projects/rehearsal-project` | 291.039 s | 306.025 s |
| `/en/projects` | No route-cache header | 5.946 s (card in main) |
| `/tr/projects` | No route-cache header | 6.062 s (card in main) |
| `/sitemap.xml` | No route-cache header | 3.204 s |

Homes/details remained `200 HIT` with unavailable content at +0/+5/+30/+120.
Meanwhile ten successful Data Cache entries existed and listings showed content
by the next sample. The first listing responses at +2.854/+3.107 seconds were
200, but their main-only parser could not prove card visibility; they are not
reported as the first visible-content confirmation.
The +290 requests returned stale fallback HTML, but diagnostics immediately
after that group showed all four artifacts regenerated with real content and
new mtimes around `16:17:17Z`. The next sampled responses at +305 were `HIT`
with content; +310/+330/+360 remained successful. The first fresh response
timestamp is a sampling bound, **not an exact 306-second regeneration latency**.

The oldest fallback artifact was written about 25 seconds before API recovery;
each entry's 300-second lifetime starts at creation, not at the recovery anchor.
Request-triggered ISR plus the stale response explains the observation. A fresh
process with the same BUILD_ID and persisted caches also returned content.
No permanent cached failure was reproduced in this completed run.

### Responsible layer and headers

The confirmed cause is **successful fallback rendering stored in Full Route
Cache**, followed by normal request-triggered ISR. The loader throws on an API
failure; the page catches it and produces an ordinary successful render. That
render is eligible for the route's 300-second cache. This is distinct from
caching an API error response as successful application data.

Actual home/detail headers were `s-maxage=300,
stale-while-revalidate=31535700`; listing headers were `private, no-cache,
no-store, max-age=0, must-revalidate`. No external cache or Age header was
observed. These response headers describe additional possible downstream cache
behavior, but only the local Next server's artifact and request behavior was
measured here.

## Sitemap root cause

The sitemap failure is **runtime**, not build-time. The force-dynamic metadata
function performs an independent no-store fetch and throws on connection/non-OK
failure. Next turns that uncaught exception into HTTP 500. Offline responses
contained no project locations, no X-Nextjs-Cache and no Cache-Control header.
After API recovery the next sample returned 200 with actual published URLs,
without a process restart or rebuild; successful responses carried
`public, max-age=0, must-revalidate`.

There is no implemented last-known-good sitemap store. Blindly retaining a
previous project's URL would conflict with later unpublication. Static public
URLs can be retained safely; project URLs require a publication-aware contract.
Absence of a local cached 500 does not prove how an external CDN caches errors.

## Warm-run results (B, C, D, E)

The healthy build also generated no public locale HTML or Data Cache entries
and made no public API requests. Taking the API offline before the first runtime
request produced the same four fallback HTML entries. The completed warm-build
recovery was sampled through +360 seconds with no intervention:

| Route | First STALE/unavailable response | First observed fresh response |
|---|---:|---:|
| `/en` | 290.798 s | 305.799 s |
| `/tr` | 290.927 s | 305.920 s |
| EN project detail | 290.898 s | 305.891 s |
| TR project detail | 291.023 s | 306.009 s |
| EN/TR listing | No route-cache header | 8.159 / 8.287 s (card in main) |
| Sitemap | No route-cache header | 2.785 s |

Recovery anchor: `2026-11-20T16:21:38.27Z`; first fresh home/detail samples:
`16:26:44Z`. Both primary runs therefore disprove permanent failure for this
sequence and identify first-runtime fallback caching irrespective of build-time
API availability.

With previously successful cache entries, a second outage retained published
content. Samples at actual outage +314 seconds were `STALE` with content;
+320-second responses were `HIT` with content. HTML mtimes advanced while the
backend was still unavailable: ISR regenerated from previously successful Data
Cache values after failed data revalidation. No unavailable page replaced that
successful content in the tested warm sequence. Sitemap continued returning 500.

After recovery, a synthetic profile revision was present in EN/TR Data Cache
entries by `16:33:15.386Z`; home/detail HTML retained the older profile at +1,
+6 and +36 seconds. Its cache artifacts still had outage-time mtimes. This is
**two layers with distinct freshness**, not proof the new data was lost or that
recovery never occurs. Revision visibility after a further Full Route Cache
window was not measured; the fixture was restored afterwards. Restarting the
same build preserved successful cached content and did not automatically flush
its HTML. The dynamic listing's original main-only visibility measurements are
subject to the streaming limitation below.

## Publication investigation (F)

The initial warm run logged four failed positive observations: EN/TR listing
cards were not found inside `main` after authenticated refresh/republish.
These are not established application vulnerabilities. React can deliver a
completed Suspense segment outside `main`, then insert it with browser script.
The original parser did not execute that script. It also could not establish
absence of withdrawn titles from the entire response by checking main text only.

The harness now separately records main text, delivered project-card markup,
hidden streamed cards, and the project marker anywhere in the entire response.
Draft-only markers were already scanned throughout the response. A regression
fixture covers streamed cards and embedded-only content. A fresh guarded online
build repeats only publication checks; the completed 300-second runs are not
rerun or relabeled as failures.

The focused online-build attempt confirmed streamed cards, but stopped before
finishing outage scenarios: both the disposable proxy's upstream timeout and
the HTTP measurement client's timeout were 45 seconds. A stalled connection to
the stopped API could race the proxy's eventual 502 response. The harness now
allows 65 seconds only for cache-investigation requests; application timeouts,
proxy settings and all identity guards remain unchanged. The failed attempt's
fixture session/user, HTTPS peers and keys were cleaned by the existing finally
paths. Its logs are retained under `phase6c07a-publication-timeout-*`.

The retry reuses the independently recovered original build, with its checked
BUILD_ID and a pristine copied runtime cache, rather than performing another
expensive build. This does not alter any completed primary timing measurement.
The completed retry recorded **42 route observations and 91 publication/security
checks: 89 passed, 2 failed**. Both failures are manifestations of one issue:

| Scenario | Actual result |
|---|---|
| Authenticated refresh; published project | Both locale homes, streamed listing cards, details and sitemap delivered the published fixture. |
| Immediate authenticated unpublish | EN/TR details and direct API returned 404; listing/home payloads and sitemap excluded the project; RSC omitted withdrawn title and draft-only sentinel. |
| Outage after obtaining unpublished results | Cached 404 tombstones and empty listings retained withdrawal; sitemap returned 500 with no project URLs. |
| Republish | EN/TR homes/details/streamed cards and sitemap immediately included the project. The initial four main-only failures were measurement errors. |
| Unpublish, then outage before any public read | Responses failed closed with unavailable HTML; no withdrawn title or draft-only data was delivered. Old successful Data Cache files still existed. |
| Restore API, restart frontend with same build/cache | **EN/TR listings delivered the withdrawn project's card again**, including title and link in hidden streamed HTML. Homes/details retained unavailable fallback HTML. Sitemap remained 200 and excluded the project. |
| Invalidation/inbox boundaries | Anonymous refresh 401, authenticated missing-CSRF refresh 403; authenticated inbox no-store, anonymous inbox 401 with no private fixture. |

### High: withdrawn project disclosure after restart

Reproduction uses only the synthetic project and real authenticated BFF writes:
warm published pages; unpublish (`saved:true`, `refreshed:true`); stop the verified
API before a public fetch can receive a 404/empty listing; request public pages;
restart the verified API and then only the frontend; GET the locale listings.

At `2026-11-20T21:16:05.576Z` and `21:16:05.724Z`, `/en/projects` and `/tr/projects`
returned HTTP 200 with the withdrawn card (`projectCard`, `streamedCard` and
`deliveredProject` all true). The unchanged BUILD_ID hash was
`9620b6c8b2e5848866dd17903d9eccc2a65c245da8e61895087df60d6eb391f0`.
Diagnostics showed eight project-containing FETCH entries after republishing,
still eight after the invalidation/outage and restart, with **zero new null
tombstones**. In contrast, a successful immediate unpublish read produced two
detail tombstones and no project-containing entries.

The default local filesystem cache persists successful data, but
`file-system-cache.js:revalidateTag` records expiry in the process-local Map
from `tags-manifest.external.js`. During the outage the invalidated read fails
instead of replacing old data with unpublished results. Restart loses that
expiry state while the persisted success is still within its TTL. The dynamic
listing reads the old success and streams the withdrawn card. Source inspection,
artifact diagnostics and the real payload observation support this root cause;
neither incorrect tag names nor missing locale paths explain these results.

This is disclosure of **previously published, subsequently withdrawn content**,
not evidence of never-published draft text or contact inbox disclosure. No
draft-only sentinel or known private value was observed. Detail content
resurfacing after a further HTML expiry, restart while the API remains offline,
multi-instance behavior and browser hydration were not tested. The demonstrated
listing disclosure alone is sufficient for the requested High-priority blocker.
The diagnostic command's successful completion means fixtures were restored and
the workflow finished; it does **not** mean all security checks passed.

## Competing explanations

| Candidate | Evidence and conclusion |
|---|---|
| Build-time fallback prerender | Ruled out for both primary builds: no public route HTML before first request. |
| Full Route Cache | Confirmed: unavailable HTML persisted while successful data/listing responses existed; artifact regeneration matches ISR. |
| Data Cache caches cold API failure | Not observed: initial offline data count zero, callback rejects before cache write. |
| Application cache independent of Next | No additional persistent cache in the reviewed loaders; React cache is request/render deduplication. |
| ISR timing/background regeneration | Confirmed stale response followed by refreshed artifact and later HIT with content; TTL is per entry. |
| Cache tags/path invalidation | Works within the live process; process-local invalidation does not survive restart alongside persisted successful data in the confirmed withdrawal sequence. |
| Failure treated as success | Confirmed at the rendered HTML layer, not the API-data callback. |
| Sitemap error handling | Confirmed uncaught runtime exception from fresh fetch. |
| Build/runtime environment mismatch | No caching-relevant mismatch: validated matching origins/cache settings, same build ID across restart, verified API/proxy targets; temporary credentials are renewed between runs. |

## Minimum remediation for separate Phase 6C-07B approval

Do not change cache duration or add retry loops to hide the cause. The smallest
candidate is to stop persisting cold API-failure UI as a successful public route
generation, while explicitly deciding the user-visible outage/error response.
`frontend/src/app/(public)/[lang]/page.tsx`, the public layout,
`projects/[slug]/page.tsx`, and `frontend/src/lib/api.ts` are the relevant review
points. Preserve 404 handling and the existing 300-second successful-data
contract. Verify the chosen Next.js 16.4.3 error-boundary/ISR behavior rather than
assuming an error component changes HTTP status or cacheability.

For `frontend/src/app/sitemap.ts`, use an explicit fail-closed outage policy:
either safe static public URLs only, or a controlled temporary-error response
if the metadata route's response controls are insufficient. Do not invent or
retain unverifiable project URLs. Changing sitemap semantics needs focused
tests in `frontend/tests/seo-routes.test.ts`.

The High blocker requires a publication-authority decision before implementing
cache changes. `frontend/src/lib/admin-revalidation.ts`, `frontend/src/lib/api.ts`,
the home/list/detail routes and public layout are the exact boundary to review.
Either publication-sensitive responses must perform an authoritative check and
fail closed (requiring final HTML caching to be addressed too), or invalidation/
withdrawal state must persist reliably with the cached data across restart and
instances. The former reduces outage availability and adds requests; the latter
requires a reviewed durable cache/invalidation design. Merely shortening TTL,
repeating `revalidateTag`, or manually deleting cache at deployment does not
establish the required immediate withdrawal guarantee. A publication-sensitive
exception to the normal 300-second contract needs explicit approval.

Recommend separate review in 6C-07B before choosing this architectural tradeoff.
Do not patch Next internals or silently introduce a cache store here. No
production application fix is implemented in this investigation.

## Remaining deployment-specific boundaries

Local single-process Next.js 16.4.3 evidence does not establish Vercel cache
durability, multi-region invalidation, rolling deployments, CDN error caching,
multiple backend/frontend replicas, or browser Router Cache/hydration behavior.
The installed version's source and real runtime take precedence over newer
documentation defaults. Relevant API references:
[unstable_cache](https://nextjs.org/docs/app/api-reference/functions/unstable_cache),
[revalidateTag](https://nextjs.org/docs/app/api-reference/functions/revalidateTag),
[route segment configuration](https://nextjs.org/docs/app/api-reference/file-conventions/route-segment-config).

## Phase 6C-07B acceptance criteria (requires separate approval)

1. Repeat A/B recovery with an actual production build/runtime, both locales,
   unchanged build ID and no manual flush/restart. Cold API errors must not
   become long-lived successful fallback HTML; define and measure the approved
   outage response and recovery bound.
2. Successful public content retains the approved 300-second data contract;
   test both Data Cache refresh and final HTML freshness across a warm outage.
   Distinguish last-known-good availability from freshness after recovery.
3. Authorized publish/unpublish updates homes, listings, details, RSC payloads
   and sitemap. Verify entire delivered responses, not just hydrated main text.
   Withdrawn/draft content must remain absent during outage and across process
   restart; any confirmed disclosure blocks acceptance.
4. Anonymous/CSRF-invalid cache invalidation stays denied; private admin/inbox
   responses remain no-store and unavailable anonymously.
5. Sitemap follows the explicitly approved outage policy, emits no fabricated
   or unverifiable withdrawn project URLs and recovers without a rebuild.
6. Run focused API/SEO/BFF regressions plus real guarded HTTPS tests. Preserve
   development fingerprints, six unrelated files, privacy and safe cleanup.
   Review provider-specific cache guarantees before claiming hosted readiness.

## Verification and cleanup

- Focused frontend mocks: **38/38** (`frontend/tests/api.test.ts`,
  `seo-routes.test.ts`, `admin-bff.test.ts`). These do not emulate actual ISR.
- Final Node harness/safety suite: **90/90**, including missing/development
  project rejection, Docker/database identity negatives, privacy classification
  and streaming-parser regressions. These are unit/mock checks, not proof of
  actual Docker isolation by themselves.
- Real primary production HTTP measurements: **77 cold + 175 warm route
  observations**, each including actual status/time/cache/state and independent
  API readiness; actual clocks exceeded the 300-second interval. Both runs
  passed **30/30** existing HTTPS transport/public checks and **25/25** isolated
  database preparation/recovery checks. The warm run also passed **8/8** real
  authentication checks and revoked its fixture sessions/administrator.
- Backend Release publish/image build, original offline `next build`, and warm
  online `next build` succeeded. Recovered cold output retained its original
  build ID. No new TestServer or complete backend suite was run: production
  application source is unchanged in this task.
- The focused third online build succeeded; its HTTP attempt then hit the
  documented timeout race. The completed focused retry reused the original
  verified build and passed **30/30** transport/public, **25/25** database and
  **8/8** authentication checks. Its **89/91** publication/security observations
  include two failures representing the single High finding above. No green
  security/release acceptance is claimed.

Evidence remains in ignored `.local/phase6c07a-{cold,warm,publication}-measurements.jsonl`
and corresponding results/frontend/API logs; interrupted/failed startup logs
are separately retained. Times in this report are UTC (Turkey is UTC+3).
No raw credentials, tokens, private messages, certificates or cache bodies are
included in this tracked report. Source files changed for this phase are the
five existing rehearsal files, new investigation harness and unit tests, and
this report; production application code is unchanged.

Final guarded `verify`, `cleanup` and `preflight` passed. Disposable HTTPS peers,
temporary users/sessions/keys, PostgreSQL container/volume/network, the positively
identified API image tag and task-owned build copies were removed. Ports 55432,
55443 and 55444 were released. Read-only development database fingerprints match
the saved baseline; all three development container identities/states match and
are healthy. All six unrelated file hashes are unchanged. External service
restarts during the earlier interruption are not attributed to this test, and
uninterrupted development uptime is not claimed.

## Files and Git

Only these eight task files belong in the local commit:

- `deploy/rehearsal/guard.mjs`: explicit guarded cache investigation commands.
- `deploy/rehearsal/https-rehearsal.mjs`: verified API lifecycle/cache diagnostics,
  production measurement hooks, original-build recovery and timeout separation.
- `deploy/rehearsal/https-auth.mjs`: passes guarded controls to the audit.
- `deploy/rehearsal/https-rehearsal.test.mjs`: missing/development target negatives.
- `deploy/rehearsal/https-cache-investigation.mjs` (new): actual timed HTTP and
  publication investigation with privacy-safe diagnostics.
- `deploy/rehearsal/https-cache-investigation.test.mjs` (new): mode, response and
  streaming-classification regressions; read-only diagnostic validation.
- `deploy/rehearsal/README.md`: usage and interpretation of diagnostic failures.
- `docs/PHASE_6C_07A_INVESTIGATION.md` (new): findings and remediation scope.

Baseline commit: `5f89a08`. The investigation commit hash is supplied in the final
task response and can be located with `git log -1 -- docs/PHASE_6C_07A_INVESTIGATION.md`.
Six unrelated Mersin/frontend files remain pending (five modified, one untracked),
with no staging or edits by this phase. No push, deployment or external resource
creation occurred. **6C-07A investigation is complete; the High finding blocks
release acceptance. Phase 6C-07B requires separate approval and has not started.**
