# Phase 5C SEO work log

Status: SEO implementation verified locally; overall Phase 5C acceptance is conditional on browser/accessibility limitations in `ACCESSIBILITY.md`. Installed Next.js: 16.4.3.

## Sitemap and robots foundation

`SITE_URL` is an optional server-only HTTPS origin supplied by the owner after hosting assigns a real URL. No invented domain or implicit localhost fallback is used. Leave it blank locally: sitemap is empty and robots omits its sitemap URL. Paths, credentials, query/fragment and loopback origins are rejected. The `.invalid` URLs in tests are fixtures only.

`/sitemap.xml` is a dynamic metadata route. It reads both localized published project listings directly from the existing public API, follows pagination, and includes homepages, listings and actual returned project slugs. It does not cache old project entries and therefore does not depend on BFF invalidation to remove unpublished projects. API errors fail the request instead of publishing a successful incomplete sitemap. No invented last-modified timestamps are emitted. Availability and status still require production HTTP verification.

`/robots.txt` allows public language routes and excludes localized administration, APIs and diagnostics. This is crawler guidance only; Phase 5B authorization and security headers are unchanged.

Executed: existing frontend baseline 100/100; new mocked SEO route tests 8/8; TypeScript passed. Relevant installed Next metadata-route documentation was read. Tests distinguish mocked API responses from real HTTP verification.

## Canonical, sharing and structured data

Home/list/detail pages define their own canonical, en/tr/x-default alternatives and Open Graph/Twitter titles/descriptions using `SITE_URL`. With no configured origin, absolute canonical/alternate URLs are omitted. Validated pagination/category query parameters are preserved in listing canonical and alternate URLs; unrelated query parameters are omitted. Project alternatives require a successful public API read in the other locale; unavailable counterparts are omitted. Missing/unpublished detail pages invoke notFound and produce no project schema.

Person JSON-LD uses only real profile name/title; CreativeWork uses the real published project's title/summary/language. URL fields are conditional on SITE_URL. No contact/identity fields, invented repositories, achievements or ratings are added. The explicit serializer escapes `<` and Unicode line separators before its single `application/ld+json` script; hostile closing-script strings are regression-tested. This narrowly scoped escaped JSON-LD replaces the earlier absence of any raw-script rendering; generic HTML content remains React-escaped.

`scripts/test-seo-http.mjs` uses a reserved `.invalid` SITE_URL only in a loopback production test process; it never contacts that domain. The combined run with existing public/privacy scripts passed **24/24**, including canonical, sharing, alternatives, JSON-LD, real sitemap data, robots, EN/TR 404 and privacy. `scripts/test-seo-publication.mjs` passed **18/18** real checks for a uniquely identified temporary project: draft→published→unpublished, sitemap inclusion, detail HTTP status and schema presence. It deletes its own project in finally and does not modify the owner's profile/content. An actual API outage returned sitemap HTTP 500 with no partial URL entries.

## Verification commands and limits

```powershell
cd frontend
npm test
npm run typecheck
npm run lint
npm run build
# Local next start: SITE_URL=https://portfolio.example.invalid; ADMIN_APP_ORIGIN=http://localhost:3001
cd ..
node --test scripts/test-seo-http.mjs scripts/test-frontend-http.mjs scripts/test-public-privacy.mjs
node scripts/test-seo-publication.mjs
node scripts/test-security-http.mjs
```

The HTTP auth/publication scripts require the explicitly provisioned ignored disposable fixture. Public production indexing must use the actual owner-supplied hosting URL later; no domain/DNS/hosting changes were made. Final suite counts and cache-outage result are recorded in `PHASE_5_VERIFICATION.md`.

## Remaining verification limits

- Full browser/assistive-technology matrix remains limited as recorded in `ACCESSIBILITY.md`.
- The intermittent development HMR loop reproduced; the underlying trigger is unresolved. Production HTTP verification was stable.

No Phase 5D work, deployment, remote changes or schema changes are included. Database writes were limited to disposable verification fixtures, which were removed; final fingerprints match the pre-test baseline.
