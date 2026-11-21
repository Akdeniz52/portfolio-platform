# Phase 6C-07B-2B — secure sitemap failure handling

Baseline: `c9a3275`. Scope is sitemap response handling only; the project caching
remediation from 2A is preserved.

## Implementation

The former metadata sitemap threw on dependency errors, leaving Next.js to emit
500. It could not express a controlled HTTP response. It is replaced by the
dynamic `frontend/src/app/sitemap.xml/route.ts` Route Handler; the old
`frontend/src/app/sitemap.ts` is removed, so there is one filesystem route.
`robots.ts` continues to reference the same `/sitemap.xml` URL.

All EN/TR pages are collected with bounded, no-store, redirect-rejecting requests
before XML serialization. Validate the response page/pageSize/count, exact page
completeness, stable counts across pagination, unique valid slugs and required
data. Explicit draft flags are rejected; authoritative publication filtering
remains the backend's responsibility. Generation rejects collections above
24,998 projects per locale to stay within the 50,000-location sitemap limit
including four static locations; larger sites would require a sitemap index.
XML values are escaped. No new cache or fallback store exists.

Success returns 200, `application/xml; charset=utf-8`, static public pages and
current published project locations. A healthy empty result includes the four
existing static locations. Dependency failures, invalid JSON and incomplete data
return 503 with a generic text body and no locations or internal error details.
Invalid/missing server configuration returns a generic 500. All responses carry
`Cache-Control`, `CDN-Cache-Control` and `Vercel-CDN-Cache-Control: no-store`.
No Retry-After is supplied because no recovery interval is known; this follows
the current task instruction rather than the design's provisional 60-second hint.

## Files

- `frontend/src/app/sitemap.ts` removed; `frontend/src/app/sitemap.xml/route.ts` added.
- `frontend/tests/seo-routes.test.ts`: XML/locale/robots, escaping, empty data,
  timeout, 500/503, malformed/missing data, incomplete later pages, draft/invalid/
  duplicate slugs, recovery and concurrent fresh requests.
- `deploy/rehearsal/https-cache-investigation.mjs`: the existing secure suite now
  also makes three parallel sitemap reads per publication state, asserting XML,
  status, no-store/CDN headers and EN/TR publication state, including outage and
  restart. Independent resource and database-marker checks remain unchanged.
- `deploy/rehearsal/README.md` and this report: execution contract and evidence.

## Verification

Baseline focused API/SEO tests: 13/13. Updated focused API/SEO/security-rendering:
27/27. Full frontend: 176/176 across 15 files. Unit/mock guard/parser: 94/94.
Nonfatal JSDOM navigation diagnostics occurred in the full frontend run.

TypeScript (`tsc --noEmit`) and ESLint completed successfully. Release backend
publish/runtime-image build and Linux Next.js 16.4.3 production build/start
succeeded. The build classifies `/sitemap.xml` as dynamic.

Real guarded `https-cache-secure-tests` completed successfully:

- 25/25 database preparation/recovery checks.
- 8/8 HTTPS authentication checks.
- 30/30 HTTPS transport/public checks (including static bundle privacy).
- 119/119 logged publication/privacy assertions; zero findings.
- 56 route observations over eight states; eight primary sitemap observations
  plus 24 additional parallel sitemap requests. Parallel successes were parsed
  as XML and checked for both localized project URLs; errors had exactly the
  generic body. All checked cache/CDN headers were no-store.

| State | Sitemap status | Fixture URL |
|---|---|---|
| Published/warmed | 200 | EN/TR present |
| Authorized unpublish | 200 | absent |
| Backend outage | 503 | absent |
| Republish | 200 | EN/TR present |
| Unpublish, outage before public read | 503 | absent |
| Frontend restart while still offline | 503 | absent |
| Backend recovery / frontend restart | 200 | absent |
| Restored publication | 200 | EN/TR present |

Recovery after the first outage returned 200 through the existing runtime before
any restart/rebuild. Later process restarts reused one BUILD_ID hash:
`14d531a3d8bf776a8aa2bb3925bc0e6cd6e08ec2a12073c9a357cddfb49db041`.
The 2A regression remained intact: no project FETCH cache/public HTML artifacts,
no withdrawn project in complete HTML/RSC/metadata, and safe profile cache retained
revalidate=300. No failed production attempt or retry occurred in this task.
Timeout/500/invalid JSON/pagination failures and escaping were unit/mocked cases;
the actual HTTPS failure scenario stopped the independently verified API peer.

Ignored local evidence: `.local/phase6c07b2b-real.log`,
`.local/phase6c07b2b-measurements.jsonl` (extracted from this run, excluding older
appended investigation records), `.local/phase6c07b2b-tests.log`,
`.local/phase6c07b2b-guards.log`, `.local/phase6c07b2b-types.log`, and
`.local/phase6c07b2b-lint.log`.

Focused backend integration regressions: **40/40**, zero failed/skipped
(`PrivacyTests`, `PublicApiTests`, `LoginPreAuthenticationTests`). The test runner
first reverified the real Docker/database marker, and fixtures verified that
marker on the actual PostgreSQL connection before creating their own randomly
named test databases. Evidence: `.local/phase6c07b2b-backend.log` and
`.local/test-results/phase6c07b2b.trx`.

## Cleanup, preservation and acceptance

The HTTPS runner revoked the temporary session, removed its disposable
administrator, restored synthetic fixtures, checked contact/admin baselines,
and removed verified HTTPS peers and temporary TLS keys. Original guard
`verify`, `cleanup` and `preflight` all passed. The owned API rehearsal image and
build context were removed after identity/attachment/path checks. Ports 55432,
55443 and 55444 were free. Evidence: `.local/phase6c07b2b-cleanup.log`.

Development API/frontend/PostgreSQL were already stopped and remained stopped;
their immutable container IDs and development volume name/creation timestamp/
mountpoint matched before/after snapshots. No development database operation was
performed and no row-level fingerprint/health claim is made. All six existing
Mersin/frontend WIP hashes matched the earlier preserved baseline; they are
excluded from this task's commit. No secrets, fixture credentials or local
evidence/build output belong in source control.

The existing staged-secret scanner initially failed because it tried to read the
deleted metadata file from the index. A local scanner copy checks deleted content
from HEAD and retained/added content from the index. The repeated scan covered all
six task paths with zero private-value/secret-pattern matches; staged diff checks
passed. This tooling retry did not change application code or test results.

Acceptance met for this isolated local production rehearsal. Ready for separately
authorized 6C-07B-2C; it was not started. No push, deployment or cloud access.

## Limits

Local HTTPS does not establish Vercel distributed-cache behavior or purge old
deployments/CDN responses. Already downloaded browser content cannot be recalled.
Changes do not promise an atomic snapshot across concurrent backend page reads;
detectable pagination drift fails closed. Production rollout remains owner-run.
Logical development row fingerprints were unavailable because its original
stopped state was preserved. No failed or skipped automated test was hidden;
hosted/CDN and real browser cache behavior remain outside this local evidence.
