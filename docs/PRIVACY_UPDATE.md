# Public contact privacy update — 17 October 2026

Targeted update after Phase 3, implemented and checked on 16–17 October. No new development phase, authentication/dashboard work, deployment, remote resource or Git push was started. No private contact value is reproduced in this report.

## Changes and privacy boundary

- Removed owner `Email` from the public `ProfileDto`, its EF projection and the frontend `Profile` type. There was no owner phone field in the existing schema/DTO. Populated legacy email storage is explicitly tested to remain absent from both EN/TR responses.
- Removed personal email text and direct email links from contact/footer, and removed unused email-link styles/copy. Both languages now show the contact form and the existing database-sourced LinkedIn profile as direct contact channels. Footer keeps identity/navigation/copyright/LinkedIn. GitHub remains only as a technical showcase in the hero and optional project repository links.
- Added a recognizable LinkedIn SVG icon with accessible link text; external links retain `noopener noreferrer`. No replacement contact address, phone number or profile URL was invented.
- Public social-link responses now permit only HTTPS LinkedIn/GitHub profile paths on exact platform hosts. Mail/phone/other channels, spoofed hosts, credentials, non-default ports, query strings and fragments are excluded. The frontend applies the same boundary defensively.
- Removed the personal seed literal. Kept the legacy profile email database column empty for migration compatibility; it is not an administrator identity field. No applied migration was rewritten and no destructive schema migration was added.
- Bumped the content cache namespace, removed the old local `.next` output/cache and rebuilt/recreated both local application containers. Active pages and assets therefore no longer serve the previous cached contact information.
- Audited source, public models, controllers, public database content, migrations, test fixtures, environment/examples, Compose configuration, metadata, descriptions and generated output. There is no public CV/download directory, JSON-LD contact schema, sitemap contact entry or owner contact metadata in this application. Existing personal contact information was found in profile storage/projection/seed and contact/footer output, not a phone field.

## Database safety and messages

The active database is the existing Docker PostgreSQL volume `abdullah-portfolio_postgres_data`. An additional custom-format backup was taken before the change: `.local/backups/pre-privacy-20261016.dump` (32,496 bytes); its archive catalog was verified. Earlier backups and the stopped native cluster were preserved.

One existing profile row had only its unused email value cleared inside a transaction. Public-content database scanning subsequently returned zero email/phone-pattern matches in all 11 audited content/settings tables. Final fingerprints differ only for Profiles and ContactMessages: the latter gained one clearly labelled local privacy verification message, bringing the total from one to two. Other 11 table fingerprints, including migration history, remain identical. No database reset, volume deletion or message deletion occurred.

The real browser contact submission on 16 October created exactly one row with subject `Privacy update browser verification 2026-10-16`; SQL verification confirmed its synthetic sender email was stored. Sender addresses, names and message bodies remain private. Contact response data is still only the localized receipt message, without sender/body echo. Existing validation, honeypot, rate limiting, size limit, timeout and duplicate-submission handling are unchanged.

There is currently **no administration dashboard**. Messages can presently be inspected only through authorized local database access; a secure inbox awaits approved Phase 4 work. No public inbox or administrator identity route was introduced. No SMTP service exists and no notification email was delivered or claimed.

## Executed verification

| Check | Result |
| --- | --- |
| Backend suite, real disposable PostgreSQL databases | 63/63 passed (51 baseline + 12 new privacy cases), 0 skipped |
| Backend Release build | 0 errors, 0 warnings |
| Frontend suite | 46/46 passed (43 baseline + 3 privacy cases) |
| TypeScript and ESLint | Passed |
| Production build with unreachable API origin | Passed |
| Existing real frontend HTTP suite | 9/9 passed on production preview |
| Existing Docker connectivity suite | 6/6 passed |
| Dedicated network/source privacy suite | 4/4 passed |
| Actual browser form → API → PostgreSQL | One new message persisted with sender retained |
| API outage and 300-second cache expiry | Passed: three reads after 310 seconds retained successful content; uncached detail showed an honest unavailable state |
| Docker | Both application images rebuilt; API, frontend and PostgreSQL healthy after restart |

The dedicated suite checks all public content endpoints in EN/TR, nested project data, exact profile keys, validation/not-found/inbox responses, rendered HTML, metadata/head, inline hydration, explicit React Server Component payloads, fetched public JavaScript/CSS/icon/font assets, source/configuration/documentation and generated static bundles. It compares against a private ignored local baseline without printing values. Sender persistence and non-echoed receipts are tested separately against PostgreSQL. Unit/component fixtures use reserved example domains, not personal literals. No test was relaxed to hide a failure.

Final 17 October combined run: all 19 HTTP/connectivity/privacy cases passed. After excluding only the new labelled privacy-test message, the existing ContactMessages row count and fingerprint exactly matched the pre-update baseline. The final application log window contained no critical/error-level entries. Evidence is retained in ignored `.local/privacy-final-http.log`, `.local/privacy-backend-tests.log`, `.local/privacy-backend-build.log`, `.local/privacy-frontend-tests.log`, `.local/privacy-typecheck.log`, `.local/privacy-lint.log`, `.local/privacy-build.log`, `.local/privacy-outage.log`, `.local/privacy-docker-build.log`, `.local/privacy-compose-final.log`, database fingerprints and `.local/test-results/privacy-update.trx`.

The first run of the new backend tests failed because adversarial social fixtures violated the pre-existing unique-platform constraint. Distinct case/spacing variants allowed the intended URL-policy tests without changing the database constraint; the full 63-test rerun passed. On 17 October Docker Engine was initially stopped; it was started and the existing services resumed, with no data recreation.

Browser verification covered EN/TR language switching with the contact hash, desktop contact/footer, mobile light theme, theme persistence, mobile menu/Escape, and absence of direct email/phone links. No JavaScript error was observed in these flows. The original real form submission and database verification are recorded in the task execution; the later visual checks did not submit duplicates. Current screenshots: `screenshots/privacy-contact-tr.png` and `screenshots/privacy-contact-en-mobile.png`.

## Remaining risks and scope limits

- Existing private backups, the stopped native cluster, old Docker image/build layers, local logs and historical captures may retain earlier information. They are not public application assets and were not uploaded or deleted. `.local/` is ignored; it is not encryption or a substitute for controlling access to backups. Do not publish these directories or restore old data into a serving instance without reapplying this update.
- Old Phase 3 screenshots were moved from `docs/screenshots/` into ignored `.local/privacy-before-screenshots/`. Historical chat attachments or copies already obtained elsewhere cannot be revoked by changing this repository. Current generated output and fetched assets were checked.
- There is no Git repository/history in this workspace, so no local Git history cleanup was necessary or performed. No claim is made about unrelated copies outside the workspace.
- Public free-text biography/project fields remain legitimate content fields. Current data passed inspection; future publishing must review text, URLs, images and downloadable documents for personal contact information. No generic redactor silently rewrites engineering content.
- Tests cover the current local application and known private baseline. They do not constitute a universal sensitive-data detector, OCR audit of future images, or a deployed CDN/browser-cache purge. No production deployment exists for this task.
- Previously documented development dependency audit warnings remain outside this targeted change; dependencies were not upgraded. Full security/performance and cross-browser review remain later approved work.

All targeted acceptance criteria are met for the verified local application. Administrator authentication preservation is not applicable because Phase 4 has not started. Docker remains available locally; the temporary production verification process is stopped after checks. No cloud operation was performed.

## Complete source/artifact change inventory

Modified backend:

- `backend/src/Portfolio.Application/Contracts.cs`
- `backend/src/Portfolio.Domain/Entities.cs` (legacy-field documentation only)
- `backend/src/Portfolio.Infrastructure/PortfolioReader.cs`
- `backend/src/Portfolio.Infrastructure/Persistence/PortfolioSeeder.cs`

Added backend:

- `backend/src/Portfolio.Application/PublicSocialLinks.cs`
- `backend/tests/Portfolio.Tests/PrivacyTests.cs`

Modified frontend:

- `frontend/src/app/[lang]/page.tsx`
- `frontend/src/app/globals.css`
- `frontend/src/components/footer.tsx`
- `frontend/src/components/home-sections.tsx`
- `frontend/src/components/social-links.tsx`
- `frontend/src/lib/api.ts`
- `frontend/src/lib/i18n.ts`
- `frontend/src/lib/models.ts`
- `frontend/src/lib/utils.ts`
- `frontend/tests/api.test.ts`

Added tests/documentation/evidence:

- `frontend/tests/privacy.test.tsx`
- `scripts/test-public-privacy.mjs`
- `docs/PRIVACY_UPDATE.md`
- `docs/screenshots/privacy-contact-tr.png`
- `docs/screenshots/privacy-contact-en-mobile.png`

Updated documentation:

- `README.md`
- `docs/API.md`
- `docs/DATABASE.md`
- `docs/FRONTEND.md`
- `docs/PHASE_3_FILES.md` (historical privacy notice)
- `docs/PHASE_3_VERIFICATION.md` (historical privacy notice)

Moved out of publishable documentation into private local archive:

- `docs/screenshots/phase-3-contact-success.png`
- `docs/screenshots/phase-3-desktop.png`
- `docs/screenshots/phase-3-light.png`
- `docs/screenshots/phase-3-mobile.png`
- `docs/screenshots/phase-3-project.png`

Ignored local evidence/state: `.local/privacy-*.log`, fingerprints, backup catalog, `.local/privacy-private-values.json`, the additional database backup and screenshot archive; regenerated `frontend/.next/` and backend build output. These are not public source deliverables. Existing tests, migrations, contact implementation, dependency versions and Docker configuration were not weakened or replaced.

## Reproducing the checks

Run the existing backend script, frontend `typecheck`, `lint`, `test`, `build`, and the existing HTTP/smoke scripts. For the production preview use port 3001 with the local API on 5080; browser writes use the CORS-approved port 3000.

`node --test scripts/test-public-privacy.mjs` additionally requires the ignored local baseline `.local/privacy-private-values.json`, captured before sanitization, to compare known values without publishing them in test source. A fresh checkout should prepare its own private baseline rather than commit personal values. Never paste that file into public test output. The outage script deliberately stops relying on a live API and waits beyond the real TTL; run only against local test services and restart the API afterward.
