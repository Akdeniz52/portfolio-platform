# Phase 5D performance review — 6 November 2026

## Environment and method

Local Windows/OneDrive workspace, Node 22.14.0, Next.js 16.4.3 production `next build`/`next start` on loopback 3001. ASP.NET Core/.NET 10, EF Core 10.0.12, Npgsql provider 10.0.3; existing Docker development API on 5080 and PostgreSQL 17. API measurements use the existing Debug/development container, not a production Render instance. A separate Release build and PostgreSQL integration tests passed. No cloud traffic, deployment, schema changes, new dependencies, keep-alive services or load generators.

Final container runtime inventory: Microsoft.AspNetCore.App and Microsoft.NETCore.App **10.0.14**.

`node scripts/measure-performance.mjs --admin` makes six sequential GETs per route: first response plus five warm responses. Duration includes reading the decoded body, not just TTFB. First requests are **not guaranteed cold cache**: persisted Next caches, OS cache, connection pooling and JIT may already be warm. This is low-volume local synthetic evidence, not real-user Core Web Vitals or Render cold-start measurement. The ignored disposable administrator must be explicitly provisioned first; the script validates its reserved identity and logs no private response bodies or cookies.

Baseline: `.local/phase5d-baseline.json`; repeat: `.local/phase5d-after.json`. The initial measurement's logout failed because the helper omitted required JSON headers/body; measurement rows were captured, and the helper was corrected without relaxing the BFF. The final run, including logout, passed. Background builds/test activity and different cache/process histories confound latency comparisons; no statistical confidence or universal percentage speedup is claimed.

## Verified focused optimization

`PortfolioReader.GetProjectAsync` previously called `Summary(language).Compile()` on every successful detail request. Two thread-safe lazy immutable delegates now compile once per language/process. They capture only the language value, never entities, a DbContext, user state or cached response data. EF list projections, split queries, publication predicates, DTO contracts and cancellation remain unchanged. The small first-use cost remains; repeated compilation/allocation is eliminated.

| Component | Before | After | Measurement | Result |
| --- | --- | --- | --- | --- |
| Detail DTO mapper setup, 200 iterations | 208.26 / 233.81 / 256.93 ms; approximately 3.95 MB allocated/run | 0.0054 / 0.0021 / 0.0017 ms; warmed repeat 40 bytes/run | Three local Release microbenchmark runs, old expression Compile versus initialized Lazy.Value lookup | Repeated compilation removed; excludes DB, mapping execution and network |
| EN detail API | 8.53 ms | 5.23 ms | Five warm requests, median, body included | Directionally improved, causal HTTP benefit inconclusive under local noise |
| Homepage initial script payload | 954,894 bytes | 954,894 bytes | Unique initial script src decoded bytes | Unchanged; no speculative frontend rewrite |

Microbenchmark evidence: `.local/phase5d-mapper-before.log`, `.local/phase5d-mapper-after.log`. A temporary .NET 10 console referenced Infrastructure and retrieved private `Summary` by reflection, warmed one compilation, then compiled the same expression 200 times in each of three rounds. After the change it retrieved `EnglishSummary`, initialized `Lazy.Value`, then performed 200 Value accesses/round with `GC.KeepAlive`. Stopwatch/GC current-thread allocation measurements include instrumentation; first-round allocation is affected by formatting/JIT. This measures setup elimination, not total endpoint throughput.

## HTTP measurements

Warm medians in milliseconds (five samples each). First-after values and raw sizes remain in the ignored JSON evidence. Admin responses were `private, no-store`. Home/detail used the existing 300s cache; listing HTML remained private/no-store with separately cached public data.

| Route | Before | After |
| --- | ---: | ---: |
| /en | 12.20 | 6.31 |
| /tr | 12.10 | 4.89 |
| /en/projects | 16.17 | 12.99 |
| /tr/projects | 14.79 | 11.19 |
| /en/projects/recomind | 10.68 | 3.57 |
| /tr/projects/recomind | 6.29 | 3.26 |
| /en/admin/login | 9.95 | 7.21 |
| /api/profile?lang=en | 4.35 | 3.38 |
| /api/skills?lang=en | 4.28 | 3.65 |
| /api/experiences?lang=en | 3.81 | 3.17 |
| /api/education?lang=en | 3.65 | 2.96 |
| /api/projects?lang=en | 4.87 | 4.75 |
| /api/projects/recomind?lang=en | 8.53 | 5.23 |
| /api/social-links?lang=en | 4.47 | 2.96 |
| /en/admin | 24.44 | 28.71 |
| /en/admin/projects | 24.92 | 29.61 |
| /api/admin/dashboard | 25.19 | 21.31 |
| /api/admin/projects | 23.08 | 20.05 |

Admin page medians regressed approximately 4–5ms while unchanged admin API medians improved. This inconsistent direction, small sample and concurrent workload do not establish a code regression; it remains explicitly reported rather than hidden. No admin rendering changes were made.

A further six-request run after the API outage/restart (`.local/phase5d-repeat.json`) measured detail API median 6.38ms, admin overview 30.97ms, project management 29.13ms and dashboard API 22.83ms. It passed the new deterministic no-store assertions and logout. The admin rendering variance remains an unresolved measurement, not a proven improvement.

## Frontend and admin review

Home/list/detail stay Server Components. Navigation/theme, contact form, admin forms and Motion Reveal have actual interactive responsibilities; no client boundary was removed without evidence. Shared public readers use React cache and success-only Next caching; home requests are parallel. Manrope stays self-hosted. Images retain next/image sizing; project card illustrations avoid unnecessary remote downloads. Reveal retains reduced-motion behavior and initially visible content. No visual/accessibility feature was removed for a synthetic score.

Initial script payloads, unique src URLs only: home 954,894 bytes (301,409 estimated gzip); list/detail 680,272 (214,933); login 636,994 (200,105); admin overview 650,123 (204,956); project management 697,055 (220,581). Offline gzip is **not actual network transfer**; script counts exclude prefetch, CSS, fonts, dynamic imports and images. These are resource baselines, not proof all bytes hydrate on every navigation. Bundle reduction is a remaining opportunity requiring a measured browser trace before redesigning animation/form boundaries.

Unique initial script counts: 14 for home/list/detail, 11 for login/overview, 13 for project management. First-after full-body durations: EN/TR home 40.04/4.89ms, lists 19.34/12.85ms, details 4.01/5.48ms, login 10.09ms, overview 26.40ms, project management 28.07ms. None is labelled a guaranteed cold-cache result.

Admin requests remain no-store; bounded pagination and pending/error states are retained. Dashboard performs seven serial counts; project lists use bounded split loading, not an observed per-item N+1 loop. With three real projects, no additional dashboard cache/query rewrite is justified. Security-related session verification on focus/pageshow is retained.

The supported in-app browser loaded the production homepage, but its read-only evaluation scope did not expose `performance` (`getEntriesByType` unavailable). Lighthouse, LCP, CLS, TBT, reliable INP, full browser request counts and actual transfer sizes were **not measured**. No browser score or new cross-browser pass is claimed. Phase 5C Firefox/WebKit and manual accessibility gaps remain open.

## Database and resilience

Read-only DTO projections use AsNoTracking and CancellationTokens. Public listing runs count plus bounded result projection; detail uses bounded split queries. Existing unique slug/FK/publication/sorting indexes were reviewed. Representative read-only `EXPLAIN (ANALYZE, BUFFERS)` list and slug predicates took 0.118ms and 0.056ms with a three-project dataset. Sequential scans are reasonable here; no index or migration was added. These representative predicates are not the complete EF split-query trace. Pool maximum remains 10, command/connect timeouts 3s in local Compose; no extra connections/background workers were added.

Public fetch timeout remains 12s, admin 45s; 300s success-only cache and 404 tombstones remain intact. A completely uncached slow backend can still delay initial content up to the fetch bound. A stopped local API is not a simulated provider sleep/wake latency distribution. No promises about actual free-tier latency are made.

Cache verification includes real EN/TR profile/project edits, publication/unpublication, disposable experience/skill changes, sitemap visibility, partial-save failure and authorized retry. The failure test initially hit stale baseline state in a second process sharing `.next`; it now performs an authorized refresh before arming the injected failure, and runs with the other native production server stopped. The original failure assertions remain intact. This does not certify multi-instance filesystem-cache coherence; that is a remaining hosting consideration.

## Verification and boundaries

See the Phase 5D entry in [PHASE_5_VERIFICATION.md](PHASE_5_VERIFICATION.md) for final executed counts, outage result and cleanup. Raw logs, private restore material and backups stay ignored. Existing HMR/reload limitation, eight moderate development-dependency findings and Phase 5C browser/accessibility gaps remain documented; dependency hardening was not started.

No Phase 5E/6, push, remote change or deployment. Acceptance is limited to the measured optimization and executed local checks; unavailable browser metrics and real hosting/cold-start behavior remain unverified.
