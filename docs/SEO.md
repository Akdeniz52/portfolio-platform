# Phase 5C SEO work log

Status: **in progress**, not phase acceptance. Installed Next.js: 16.4.3.

## Sitemap and robots foundation

`SITE_URL` is an optional server-only HTTPS origin supplied by the owner after hosting assigns a real URL. No invented domain or implicit localhost fallback is used. Leave it blank locally: sitemap is empty and robots omits its sitemap URL. Paths, credentials, query/fragment and loopback origins are rejected. The `.invalid` URLs in tests are fixtures only.

`/sitemap.xml` is a dynamic metadata route. It reads both localized published project listings directly from the existing public API, follows pagination, and includes homepages, listings and actual returned project slugs. It does not cache old project entries and therefore does not depend on BFF invalidation to remove unpublished projects. API errors fail the request instead of publishing a successful incomplete sitemap. No invented last-modified timestamps are emitted. Availability and status still require production HTTP verification.

`/robots.txt` allows public language routes and excludes localized administration, APIs and diagnostics. This is crawler guidance only; Phase 5B authorization and security headers are unchanged.

Executed: existing frontend baseline 100/100; new mocked SEO route tests 8/8; TypeScript passed. Relevant installed Next metadata-route documentation was read. Tests distinguish mocked API responses from real HTTP verification.

## Remaining Phase 5C work

- Page-specific canonical/hreflang, localized Open Graph/Twitter inheritance and privacy-safe structured data.
- Production HTTP indexing, missing/unpublished route status, sitemap publication changes and outage behavior.
- Accessibility audit/fixes, contrast measurements, keyboard and dialog checks.
- Available browser engines and all six requested viewports; public/admin interactions and reload observation.
- Final backend/frontend/security/privacy/cache regression and complete acceptance report.

No Phase 5D work, deployment, remote changes, database writes or schema changes are included.
