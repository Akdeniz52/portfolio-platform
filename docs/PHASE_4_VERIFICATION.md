# Phase 4 verification — 4 November 2026

## A. Acceptance status

**Not fully completed.** Essential CRUD, authentication and production cache failure/recovery have now been exercised. The requested mobile/tablet administration matrix remains unverified because the browser viewport override did not apply and the Windows fallback stopped for URL-policy enforcement. Do not treat this as a passing responsive test or a proven application defect. Phase 5/6 have not started; no push, deployment or remote changes occurred.

This report combines the 2 November checkpoint with the 3–4 November continuation. Historical results are explicitly separated below.

## B. Actual browser evidence

Production runtime: Next.js 16.4.3, `next build` / `next start`, local port 3001 against the original API, then port 3003 against a separately seeded test database/API on 5081 with a separate copied build/cache. Browser actions used the actual UI, not HTTP or component mocks.

| Flow | Observed result |
| --- | --- |
| Login/dashboard | Successful login; original totals 3 projects, 2 published, 1 draft, 28 skills, 3 experiences, 2 messages/2 unread. Isolated inbox fixture later showed 26/26. |
| Invalid credentials | Generic failure, no account details exposed. |
| Experience | Required-date validation rejected an empty date. Native keyboard entry produced `1900-01-01`; it survived editing another field, save and reload. Disposable create, edit, publish, read and confirmed delete passed. |
| Education | Disposable create, edit, reload/read, publication visible on EN/TR homepages, confirmed delete passed. |
| Skill categories | Disposable create, edit, reload/read and confirmed delete passed. |
| Project categories | Disposable create, edit, reload/read and confirmed delete passed. |
| Social links | Unapproved URL rejected. In the isolated seeded database, deleted a seeded test LinkedIn row, created a disposable draft link, edited its URL, reloaded and confirmed persistence, then deleted it. Original social records untouched. |
| Profile | In isolated UI, changed EN/TR professional titles; save and reload retained values. Both actual public browser language views displayed the new titles. |
| Settings | Saved EN/TR site titles, reloaded the form, verified the TR public document title. |
| Inbox | 26 artificial messages; Next reached page 2 and Previous returned. Detail showed only the synthetic sender. Read/unread changed and read state survived reload. Cancel preserved the selected message; confirmed delete removed it. Reload showed 25 remaining and empty page 2 with Previous available. |
| Expiration | Expired only the fixture account's DB sessions; clicking Save redirected to login with an explicit expired-session message. |
| Logout/Back | Sign out reached login; Back returned to login without protected content. |
| Theme/localization | Profile EN→TR→EN worked; DOM theme changed light→dark. |
| Desktop | Actual 1280px viewport, 1265px document width; no horizontal overflow on observed profile/inbox pages. |

Earlier actual-browser evidence retained from 2 November: project draft/create/list, publish, EN/TR public detail, title/description/tag editing, unpublish/public not-found and deletion; disposable skill create/edit/delete; anonymous protected-route redirect. These were not rerun as new tests in this continuation.

### Date and tab investigation

The automation `fill('2020-01-01')` did not update the controlled native date input reliably; another field edit cleared it. Keyboard segment input worked and persisted through API/database-backed reload. The earlier 13/13 component suite covered ISO date serialization. No application date change was justified by the evidence.

Development-tab accessibility/clipboard/document-context errors were recovered by using a fresh production tab and DOM snapshots. Some action calls timed out even though the subsequent DOM confirmed success; operations were inspected before retrying to avoid duplicate writes.

### Remaining browser limitation

`viewport.set({width:390,height:844})` returned, but the DOM and screenshot remained at 1280px, including a fresh tab. Thus mobile/tablet layout, mobile menu and mobile dialogs are **not verified**. The native Chrome fallback then reported that it could not reliably determine the Windows browser URL for policy enforcement and stopped Computer Use for the turn. No further UI inputs were attempted. Desktop UI evidence does not substitute for the missing viewport matrix. Not every field-level error permutation was exercised in the browser; backend/component tests provide the broader validation coverage.

## C. Production cache

New `node scripts/test-admin-cache-failure.mjs`: **11/11 passed** against a real production child server on loopback port 3002. A child-process-only CommonJS loader instruments the compiled `refreshPublicContent` function. It does not edit application sources/build files, expose a test endpoint or add a production configuration switch. Compiler output changes fail the injection check.

Observed: authenticated profile mutation returned HTTP 200 with `saved:true, refreshed:false`; persisted value was readable; warm EN/TR pages stayed stale; retry while faulted returned 503; anonymous retry returned 401; removing the fault and authenticated retry refreshed both languages. Original profile restored in `finally`, session revoked, child stopped. First attempt failed its warm-content assertion because raw HTML escaped text; DOM text comparison fixed the test precondition, without weakening the assertion or changing application code.

Previously executed, retained evidence: `test-admin-production-cache.mjs` **46/46**, including profile restoration, draft/publish/edit/unpublish, detail/cards/home/category/page-one and EN/TR; unpublished API detail 404. `test-admin-outage.mjs` passed warm stale content, honest uncached error, checks beyond the 300-second TTL and API recovery. These older successful tests were not presented as new runs. The saved-but-refresh-failed UI wording/retry remains component-tested; the new runtime test verifies the real HTTP/data/cache behavior.

## D. Cleanup and data preservation

- Original DB: exact reserved-domain fixture administrator and sessions deleted by `Cleanup-Phase4TestAdministrator.ps1`; other legitimate accounts preserved (zero existed), remaining users/sessions zero, old credentials returned **401**. Owner must provision their own administrator interactively using `scripts/Provision-Administrator.ps1`.
- Isolated DB: test administrator, its sessions and all synthetic inbox messages removed; final users/sessions/messages **0/0/0**. Test settings removed and profile titles restored. Its API and frontend processes stopped. The uniquely named isolated database/schema and synthetic seed baseline remain as inactive local test artifacts; no database drop/reset or volume deletion was performed.
- Original data fingerprint before/after matches every table except the profile's legitimate UpdatedAt change. All persisted profile DTO fields match the pre-test snapshot; `assetsReviewed` is a validation-only DTO flag, not a stored column. Historical messages and original projects/social links remained intact.
- Backup `.local/backups/phase4-resume.dump` created before mutation and its pg_restore catalog checked. Prior backups preserved. Private fixtures, backups and logs remain ignored by Git.

## E. Executed checks and evidence

| Check | Result | Run/evidence |
| --- | --- | --- |
| Backend real PostgreSQL tests | 116/116 | 3 Nov, `.local/phase4-resume-backend.log` |
| Frontend suites | 90/90 | 3 Nov, `.local/phase4-resume-frontend-tests-elevated.log` |
| Real BFF auth/security HTTP | 14/14 | 3 Nov, `.local/phase4-resume-admin-http.log` |
| Production runtime invalidation failure | 11/11 | 3 Nov, `.local/phase4-runtime-failure.log` |
| Public HTTP + privacy | 13/13 (9+4) | 3 Nov and final 4 Nov rerun, `.local/phase4-completion-public.log` |
| Smoke/connectivity | 6/6 | 4 Nov, `.local/phase4-resume-smoke.log` |
| TypeScript | Passed | 4 Nov, `.local/phase4-resume-typecheck.log` |
| ESLint | 0 errors/warnings | 4 Nov, `.local/phase4-resume-lint.log` |
| Next production build | Passed | 3 Nov, `.local/phase4-resume-build.log` |
| Backend Release build | 0 errors/warnings | 4 Nov, `.local/phase4-resume-release.log` |
| Docker | postgres/api/frontend healthy | 4 Nov; bounded five-minute logs had zero critical-pattern matches |

Commands: `scripts/Test-Backend.ps1`; `dotnet build backend/Portfolio.slnx --configuration Release --no-restore`; `npm test -- --reporter=dot`; `npm run typecheck`, `npm run lint`, `npm run build`; `node scripts/test-admin-http.mjs`; `node scripts/test-admin-cache-failure.mjs`; `node --test scripts/smoke-test.mjs` with origin 3000; `node --test scripts/test-public-privacy.mjs scripts/test-frontend-http.mjs` with production origin 3001. The sandbox frontend test attempt stalled; the authorized normal local execution passed 90/90. No assertion was disabled.

The five earlier navigation lint warnings were already corrected at the previous checkpoint; this continuation changed no application code. Sixteen moderate development-dependency audit findings remain from the earlier audit; no new audit or broad dependency upgrade was performed here.

## F. Version control and remaining gate

Baseline `2e5c0c4`, date regression `8508b7a`; new runtime cache test committed as `c396d47` after syntax, runtime, staged diff and known-secret/path checks. Repository-local author remains the owner's approved GitHub noreply identity. No global Git configuration, remotes or history changed.

Files changed in this continuation: `scripts/test-admin-cache-failure.mjs`, this report, `docs/ROADMAP.md`, `docs/TROUBLESHOOTING.md`. Application architecture and code unchanged.

The remaining acceptance gate is actual mobile/tablet admin verification (forms, navigation, dialogs and overflow) using a working viewport-capable browser. Phase 4 must remain pending until this evidence exists. Phase 5 requires explicit user approval and has not begun.

Permanent privacy: no owner personal email/phone in public HTML/API/RSC/JS/assets/metadata; direct contact remains form + LinkedIn, GitHub technical showcase only. The privacy tests check known private values and dangerous contact links without printing those values.
