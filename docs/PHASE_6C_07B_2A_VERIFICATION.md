# Phase 6C-07B-2A — secure public project rendering

Baseline: `62152ef`; implements only the project rendering portion of the approved
design. Sitemap failure handling/503 is deferred to 6C-07B-2B.

## Change

Project list/detail readers bypass `unstable_cache` completely. Their existing
bounded `fetch(cache: no-store)` now runs outside any persistent DTO cache;
request-local React deduplication remains. Safe non-project readers retain
`unstable_cache` with 300-second revalidation and existing privacy tags.

Home, lists, details and metadata establish `connection()` outside their error
handling; home/detail no longer export ISR/static-parameter declarations.
Cache Components stays disabled. No pending public layout or visual file is
edited. EN/TR project-bearing responses receive no-store CDN directives; backend
project response headers are applied at send time, including errors.

Published-only backend predicates, DTOs, pagination, auth/CSRF/cookies/contact and
translations are unchanged. The current localized unavailable UI remains distinct
from an authoritative empty list. It can return HTTP 200 as UI/streaming output,
but contains no old project data and must be no-store, never persistent successful
project content. This phase does not promise arbitrary 503 from Server Components.

## Files

- `frontend/src/lib/api.ts`: fresh publication-sensitive reads; safe cache retained.
- `frontend/src/app/(public)/[lang]/page.tsx`, `projects/page.tsx`,
  `projects/[slug]/page.tsx`: request-time rendering and metadata.
- `frontend/next.config.ts`: scoped browser/CDN no-store directives.
- `backend/src/Portfolio.Api/Program.cs`: project API no-store policy.
- `frontend/tests/api.test.ts`: fresh-read/withdrawal/outage and safe-cache regression.
- `deploy/rehearsal/guard.mjs`, `https-rehearsal.mjs`,
  `https-cache-investigation.mjs` and their two test files: explicit guarded secure
  regression command; strict findings, cache artifacts, RSC/HEAD and offline restart.
- `deploy/rehearsal/README.md`, this report: execution and evidence.

## Verification

Baseline focused frontend tests: 38/38. Updated full frontend suite: **164/164**;
includes API, SEO, admin, privacy/security rendering and contact coverage. TypeScript
`tsc --noEmit` and ESLint completed successfully. Guard/parser suite: **94/94**.
These are unit/mock checks, not production-cache evidence.

Backend Release publish and the production Docker runtime stage built successfully.
The live runner uses real `next build`/`next start`, actual PostgreSQL synthetic
fixtures, authenticated BFF mutations and certificate-verified local HTTPS.
All stop/restart/write actions retain independent Docker/database-marker checks.

The first live attempt detected a measurement defect: dynamic detail markup can
arrive in a second streamed `main` after the loading `main`. Its whole-body project
marker was present, while the first-main-only positive detector missed it. The
parser now checks all delivered main fragments, with a regression fixture. Privacy
checks still scan complete response bodies and RSC. This is not relaxed absence
checking. Failed-attempt logs are retained separately; the corrected final run
completed successfully.

The first attempt also failed at offline frontend restart: direct frontend health
passed but proxy requests returned 502. The harness had automatic IP allocation
and a fixed proxy upstream map, allowing restart-time reassignment while another
peer was stopped. HTTPS peers now request distinct fixed addresses within the
independently inspected rehearsal subnet. Unknown roles, non-private/invalid
subnets and occupied addresses are rejected; actual assigned addresses are
asserted on every start. This changes disposable harness networking only; resource
identity and PostgreSQL guards remain intact. The failed attempt's peers/keys
were removed and its disposable database was subsequently cleaned through the
guard before retry, including any remaining synthetic fixtures.

The original 07A baseline captured two actual withdrawn-list disclosures after
restart. Additionally, the five current API unit tests were run with only the
API module redirected to an ignored copy from `62152ef`: **2 failed / 3 passed**,
as expected (project cache bypass assertions). All five pass on corrected code.
This is a unit-level negative control, not a fresh reproduction of the old Docker
runtime. The secure command now asserts zero findings rather than merely logging
them; it also rejects project FETCH entries/public HTML artifacts and confirms
safe profile entries retain revalidate=300. No old baseline build is rerun here.

### Final production result (2026-11-21)

`REHEARSAL_PROJECT=portfolio-6c-rehearsal node deploy/rehearsal/guard.mjs
https-cache-secure-tests` completed with exit 0 against the verified disposable
Docker/PostgreSQL environment:

- **25/25** database recovery/preparation checks.
- **8/8** real HTTPS authentication checks.
- **30/30** real HTTPS transport/public checks.
- **119/119** logged publication/privacy assertions; zero findings. Additional
  blocking RSC, HEAD, API header and cache-artifact assertions also passed.
- **56** route observations across eight states: warmed publication, immediate
  withdrawal, outage, republication, withdrawal followed by outage before a public
  read, frontend restart while offline, recovery/restart, restored publication.

EN/TR home, listing and detail complete HTML and RSC did not disclose the withdrawn
title, summaries, descriptions or draft sentinel. Metadata is included in the
whole-response checks. Project API 200/404 responses and frontend HTML/RSC were
no-store; HEAD retained CDN-Cache-Control and Vercel-CDN-Cache-Control no-store.
No public locale HTML or project-tagged FETCH entry persisted in any measured
state; safe profile FETCH entries retained revalidate=300.

All eight artifact snapshots used one BUILD_ID hash
`f6b52f9f335492a2dbc3cd40102330d775aadd62b2e7d0da99e83d99a65d2148`.
Thus the offline/recovery process restarts reused the existing build and cache,
without rebuilding. Republishing restored project visibility. An unavailable
frontend page and a streamed not-found page can have HTTP 200; the direct backend
withdrawn detail returns 404. Outage sitemap responses still return 500 without
project locations; controlled sitemap 503 remains deferred.

Local, ignored evidence: `.local/phase6c07b2a-real.log`,
`.local/phase6c07a-secure-measurements.jsonl`,
`.local/phase6c07b2a-tests.log`, `.local/phase6c07b2a-guards.log`, and
`.local/phase6c07b2a-old-regression.log`. The reused measurement filename is not a
claim that these results came from the earlier 07A implementation.

## Limits and preservation

Development PostgreSQL was already stopped. The attempted read-only SQL fingerprint
failed because it was not running; it was not started. Accordingly, this phase
cannot claim a before/after logical-row fingerprint or development health check.
Container IDs/states and volume identity matched the before snapshots; development
resources were never lifecycle or mutation targets. All six pre-existing WIP
hashes matched their baseline.

Sequential fresh frontend processes share the same build/cache artifacts in the
regression; simultaneous separate origins and Vercel distributed caches are not
proven. No claim of browser Router Cache/back-history erasure: the guarantee covers
new server responses after acknowledged unpublication, not bytes already downloaded
or requests that overlapped the commit. Hosted old deployments/CDN objects need the
owner's separate rollout controls. No push, deployment or production connection.

Project-card navigation uses Next Link without a prefetch override; no custom
client project-data cache was introduced. Already downloaded/prefetched RSC may
still be reused by client navigation. This run tests fresh RSC network responses,
not browser back/forward behavior, bot-specific metadata rendering, conditional
If-None-Match or every pagination/category variant. Those are not claimed verified.

### Cleanup and acceptance

The runner revoked the temporary session, removed its disposable administrator,
restored the synthetic publication fixture, checked fixture/admin baselines, and
removed HTTPS peers and temporary keys. PostgreSQL was stopped during the later
pause, so the standard cleanup guard correctly refused to operate. A local
read-only inspection independently checked its container/image/Compose labels,
instance nonce, volume/network identity, exact mounts, sole resource attachments
and free loopback port. Only that verified container was resumed; the original
guard verified its existing PostgreSQL disposable marker before any removal.
No database marker was recreated and no development service was started.

Original `verify`, `cleanup` and `preflight` all passed. The owned API rehearsal
image and build context were removed after identity/attachment/path checks.
Ports 55432, 55443 and 55444 were released. Development resource snapshots and
six unrelated WIP hashes remained identical.

**6C-07B-2A acceptance met for fresh local production server responses.** The
confirmed restart/outage disclosure was absent in the final regression. First-run
measurement/network failures were fixed and rerun, not counted as passes. No
remaining blocker for separately authorized 6C-07B-2B; Phase 6C-07 as a whole is
not complete. Increased project API reads and unavailable project UI during API
outages are intentional costs of requiring current publication authority.
