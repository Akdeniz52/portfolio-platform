# Frontend architecture

The existing Next.js 16.4 / React 19.3 application serves the public portfolio and authenticated admin workspace. Hosting remains deferred. The targeted privacy update removes the owner email from the public profile DTO and limits public social channels; see `PRIVACY_UPDATE.md`. Admin routes and contracts are described in `AUTHENTICATION.md` and `ADMIN_DASHBOARD.md`.

## Routes and rendering

| Route | Strategy | Data / failure behavior |
| --- | --- | --- |
| `/` | Static redirect | Always redirects to `/en` |
| `/en`, `/tr` | On-demand static generation + ISR, 300 seconds | Empty `generateStaticParams` means builds do not contact the API. The first visit fetches real content. Sections show explicit unavailable/empty states when appropriate. |
| `/{lang}/projects` | Server rendered query-dependent route | Validated page/category parameters; all public GETs use Next Data Cache with a 300-second TTL. No browser polling. |
| `/{lang}/projects/{slug}` | On-demand static generation + ISR, 300 seconds | Real project details; API 404 invokes `notFound`, temporary failures show a distinct unavailable state. Invalid slugs are rejected before fetching. |
| `/diagnostics` | Static internal diagnostic UI | On-demand button calls unchanged `/api/connectivity`; excluded from indexing. |
| `/api/health`, `/api/connectivity` | Existing runtime health endpoints | Existing no-store connectivity behavior retained. |

`src/lib/api.ts` owns typed server requests, HTTP errors, 12-second read timeouts and shared cache tags. React `cache` deduplicates layout/page/metadata calls during a render. Next's `unstable_cache` persists parsed successful results for 300 seconds; the enclosed HTTP request uses `no-store` to avoid a second cache layer. Transient HTTP/network failures throw before a cache value is written, retaining a previously successful value during failed revalidation. A real 404 is cached as a null tombstone, so unpublished content can disappear on revalidation instead of persisting as stale success.

The initial fetch-only approach failed an actual test after the 300-second TTL: a caught fetch error could replace a full-route cache entry with fallback UI. The success-only wrapper fixes that behavior. This app deliberately retains Next's supported non-Cache-Components ISR mode rather than switching the entire rendering architecture to `cacheComponents` in Phase 3; `unstable_cache` is documented but superseded by `use cache` for applications opting into that newer mode. Revisit during a planned framework upgrade.

No Redis, artificial keep-alive or scheduled polling exists. A first visit after cache eviction can show an outage message. An initially unavailable ISR page may remain in the route cache for up to 300 seconds before regeneration; a reload is not a force-invalidation endpoint. Cache retention is subject to platform eviction/deployment behavior.

Tags are `portfolio`, `portfolio:{lang}`, and `portfolio:{resource}:{lang}`. After an authorized content write commits, the BFF immediately expires the fixed `portfolio` tag and both localized layout paths. Failed refresh is reported separately from successful persistence, with a protected retry. Private message operations do not invalidate public content. Direct API maintenance writes bypass this BFF invalidation and need a subsequent authenticated refresh.

The privacy update uses the new `public-content-v2-private-contact-removed` cache namespace. Old local `.next` output was removed and Docker containers rebuilt so stale rendered HTML/RSC and old public chunks are not served. The version bump alone does not purge an already rendered route or a browser's existing copy; privacy-sensitive changes require replacing generated output as well.

## Configuration and browser writes

- `API_INTERNAL_BASE_URL`: private server-side API origin. Native: `http://localhost:5080`; Compose: `http://api:8080`.
- `NEXT_PUBLIC_API_BASE_URL`: public, non-secret browser API origin. Local: `http://localhost:5080`. In a production build this value is embedded at build time, so rebuild after changing it. This must be an HTTPS origin for a future HTTPS site.
- CORS must allow the actual browser origin (`http://localhost:3000` locally). Port 3001 is used only for read-only production verification; use 3000 for actual browser contact tests.

Contact POST goes directly from the browser to the public API with `credentials: omit`. It avoids adding a BFF hop to the existing direct-peer IP limiter. Proxy trust/real client-IP attribution behind Render remains a deployment/security decision for later phases; untrusted forwarded headers are never promoted by the frontend.

React Hook Form + Zod mirror field lengths, trimming and control-character rules. Backend validation is authoritative. Only HTTP 201 confirms saving. HTTP 400 maps field errors, 413/415 are rejected, 429 reports a wait (using Retry-After when the browser can access it), 5xx reports unavailability. The backend does not currently expose Retry-After through CORS, so cross-origin browsers use the localized one-minute guidance. Requests show a slow-start notice after eight seconds and abort after sixty seconds. Timeout/network errors explicitly acknowledge uncertain delivery; there is no automatic resubmission. Pending submissions are disabled. Input is retained on failure and cleared only on confirmation. The website honeypot remains in the actual request.

## Presentation and content boundaries

- Server-rendered content sections; client boundaries only for navigation, themes, forms and restrained Motion reveals.
- Manrope variable font is bundled locally; no Google Fonts network dependency during build. Monospace eyebrows and a serif letterform are decorative typography.
- CSS design tokens implement separately tuned dark/light palettes, card surfaces, borders, spacing and focus states. Dark is the default; next-themes persists preference and sets the root class before hydration.
- Radix Dialog provides focus trapping, focus return and Escape dismissal for the mobile menu. A locally owned shadcn-style Button uses Slot/CVA. Native details/summary keeps the timeline keyboard-accessible. Motion and CSS respect reduced motion; content never starts invisible.
- Conceptual architecture/project illustrations use CSS and Lucide; they are labelled as concepts, not product screenshots. Real image URLs render only if present. HTTP(S) and local paths are allowed, script/protocol-relative URLs rejected.
- No CV, repository/demo link, photo, additional project or achievement was fabricated. The draft portfolio project stays hidden. GPA is intentionally omitted because the API has no verification flag and the supplied number was not independently verified. Unknown employment end dates are explicitly unconfirmed.
- Category filters derive from the first 50 published projects and send a real category query to the API. This covers the current two-project dataset. A larger taxonomy should use a dedicated published-category endpoint in an approved backend change rather than fetching unbounded pages.
- UI copy, validation and statuses are EN/TR. Backend localized content is displayed unchanged; proper names and technical names supplied in English by the API remain as supplied. Language switching preserves nested paths, query and hash. A full document navigation ensures the correct root `html lang` and layout.
- Contact provides the form and the database-sourced LinkedIn profile only. Footer contains no email/phone links or GitHub contact shortcut. GitHub remains in the hero as a technical portfolio link. Sender email is still required in the private contact submission; it is never a recipient address or returned in the receipt. No email notification service exists.

## Verification commands

```powershell
cd frontend
npm ci
npm run typecheck
npm run lint
npm test
npm run build
cd ..
./scripts/Test-Backend.ps1
node --test scripts/smoke-test.mjs
# Production frontend on port 3001, healthy API on 5080:
node --test scripts/test-frontend-http.mjs
```

`scripts/test-frontend-outage.mjs` is a deliberate local outage test: warm `/en` on the production server, stop only the local API, run the script, and restart the API afterward. It waits past the real cache TTL and checks three subsequent reads plus an uncached detail error state. Do not run it against production. Vitest uses isolated fixtures/mocks to test interaction and HTTP branches; it does not claim real persistence. The backend suite and browser-to-PostgreSQL verification provide separate persistence evidence.
