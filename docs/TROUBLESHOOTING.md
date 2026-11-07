# Local troubleshooting

- **.NET SDK version unsupported:** install .NET SDK 10 or use `.tools/dotnet/dotnet.exe` if the portable SDK exists. .NET 9 cannot build `net10.0`. Set `DOTNET_CLI_HOME` to `.local/dotnet-home` and `NUGET_PACKAGES` to `.cache/nuget` if working in a restricted environment.
- **npm cache access denied:** set `$env:npm_config_cache = Join-Path $PWD '.cache/npm'` from the project root before npm commands. This changes only the current shell, not global npm configuration.
- **Docker command unavailable:** install/start Docker Desktop with Linux containers yourself, or use native setup. YAML inspection alone does not verify image builds or service health.
- **Port in use:** this project defaults to database port 5433 to avoid typical installed services on 5432. Change `.env` ports and matching native frontend/test configuration. Do not stop unrelated services.
- **PostgreSQL restricted-token error in an agent sandbox:** native `initdb` can require running outside the sandbox. Run the local script yourself from a normal PowerShell session if needed. No administrator install is required by these scripts.
- **Password mismatch after changing `.env`:** an existing database retains its original password. Restore your local settings or intentionally rotate the role password using PostgreSQL tools. The scripts never silently reset a database.
- **Readiness 503:** check that the chosen PostgreSQL instance is running, port/credentials/database match, and `ConnectionStrings__DefaultConnection` is present. Liveness can correctly stay 200 while readiness is 503.
- **Frontend connectivity 503:** inspect server-only `API_INTERNAL_BASE_URL`; host-native uses localhost, Compose uses `api:8080`. Restart Next.js after environment changes. Checks time out rather than report success.
- **OpenAPI 404:** it is exposed only in Development.
- **CORS failure:** configure the exact browser origin, including scheme and port, without a trailing slash. No wildcard or credentialed policy is enabled in Phase 1.
- **Health is ready but public API returns 503:** readiness intentionally preserves the Phase 1 connectivity check. Apply the explicit migration with `./scripts/Invoke-LocalDatabase.ps1 -Action Migrate`. Check server logs for missing-table errors without sharing credentials.
- **Public API returns empty collections/profile 404:** run `./scripts/Invoke-LocalDatabase.ps1 -Action Seed` after migration. Unpublished content, including the unfinished portfolio-platform project, is intentionally hidden.
- **EF tool cannot find .NET 10:** use the provided scripts; they set DOTNET_ROOT and PATH for the workspace-local SDK. A globally installed .NET 9 runtime cannot run the pinned dotnet-ef 10 tool.
- **Contact 429:** the direct remote IP has exceeded five attempts per minute, including invalid submissions. Honor Retry-After. Do not add arbitrary forwarded-header trust to bypass the limit.
- **Contact 413:** the JSON request exceeds the 32 KiB limit. The message field itself is limited to 5,000 characters.
- **Backend integration tests fail before assertions:** start local PostgreSQL and use `Test-Backend.ps1`. The test role needs CREATE DATABASE permission. Tests refuse non-loopback servers and never use the portfolio database for resets.
- **Portfolio/diagnostic route:** open `/en` or `/tr` for the portfolio and `/diagnostics` for connection checks. Phase 4 administration is at `/en/admin` or `/tr/admin` and requires an explicitly provisioned account.
- **Native PostgreSQL startup refused after Docker migration:** this is intentional. Docker now owns the current database; the native cluster is a stopped rollback snapshot. See `DATABASE.md` before any deliberate switch. Never delete the volume to resolve this warning.
- **Docker installed but command unavailable:** this user's installation is under `C:\Users\akden\AppData\Local\Programs\DockerDesktop`; a new shell may be needed for PATH changes. Check the actual Engine with `docker info`, not just the CLI version. Start Docker Desktop, then retry a failed local build after the Engine is healthy.
- **Contact works in tests but browser reports network failure:** check `NEXT_PUBLIC_API_BASE_URL` and exact CORS origin. Direct public contact requests are allowed from port 3000. Production verification on 3001 can perform authenticated BFF writes when its `ADMIN_APP_ORIGIN` is configured, but that does not authorize direct cross-origin contact requests. Public environment values require rebuilding production output after changes.
- **Content stays visible while API is stopped:** expected successful-cache behavior. New uncached content shows an unavailable state. Updating or recovering content may require the 300-second revalidation interval; reload does not force cache invalidation.
- **Development dependency audit warnings:** see the dated Phase 3 report. Do not apply npm's incompatible framework-config downgrade blindly.

Inspect Compose logs with `docker compose logs api frontend postgres`. Native PostgreSQL logs are in ignored `.local/postgres.log`. Never share `.env` or connection strings in diagnostic reports.
# Administration troubleshooting

- Login unavailable: check all Docker health checks, `ADMIN_APP_ORIGIN` and matching
  server-only gateway keys. Initialize local configuration without printing secrets.
- 401: missing/expired/revoked session; sign in again. 403: authorization or CSRF
  rejection. Use the configured exact origin, not an alternate hostname/port.
- 409 while saving: reload the record and check unique slug/platform or category
  relationships. Never blindly overwrite another edit.
- Saved-but-refresh-failed: use the authenticated refresh retry; do not repeat create.
- Local production check: run `node node_modules/next/dist/bin/next start --hostname
  127.0.0.1 --port 3001` in frontend with `ADMIN_APP_ORIGIN=http://localhost:3001`.
  Build first; stop this server before replacing its `.next` output.
- Logout during API outage clears the browser cookie but cannot guarantee server
  revocation until service recovery or absolute expiry; see AUTHENTICATION.md.
- Browser automation date input: if `fill()` appears to populate a native date but
  the value disappears after another field edit, test native keyboard segments and
  verify save/reload before changing application code. That path passed in Phase 4.
- Browser viewport overrides must be checked against actual document dimensions
  and a screenshot. A successful tool return alone did not resize the IAB on 4 November;
  actual six-width checks worked on 5 November. Coverage is in PHASE_5_VERIFICATION.md.
  Stop UI work when browser policy enforcement cannot establish the current URL.
- Runtime cache-failure check: with a fresh production build and an explicitly
  provisioned disposable local administrator, run `node scripts/test-admin-cache-failure.mjs`.
  It uses loopback port 3002, ignored local fixture files and child-process-only
  instrumentation; since Phase 5E it changes only a uniquely named disposable project,
  deletes that fixture and stops the child in `finally`. It never changes the owner's profile.
  Do not run concurrent verification processes sharing `.next` or deploy its local artifacts.

## Intermittent development reload

On 5 November the dev server emitted Turbopack `restart` updates for an entry chunk
list, followed by repeated document requests. Restart counters were zero and the
frontend had no source bind mount. Do not assume a redirect loop or OneDrive watcher
problem without evidence. Restarting cleared the observed state, but a cache-off/on
experiment did not establish a permanent remedy; the original settings were restored.
See PHASE_5_VERIFICATION.md for evidence and the unresolved trigger.

If it recurs, preserve Console and Network logs before restarting. Distinguish
Document requests/HMR reconnects from component updates. Collect bounded frontend
logs and container restart/mount information without printing configuration secrets.
Never delete PostgreSQL volumes or reset data to resolve frontend development state.

## Phase 5E HMR findings and owner-only browser checklist

On 7 November the supported in-app development tab again emitted Fast Refresh/rebuilding/HMR reconnect messages; a bounded three-minute frontend log contained 85 GET /en entries. The container had zero restarts, no mounts and one next-dev/server process tree. This rules out a direct OneDrive bind-mounted source watcher in this configuration, not every filesystem/runtime cause. The count alone cannot identify navigation versus prefetch or prove a root cause. Historical Phase 5A document/restart evidence remains distinct from this sample. No speculative framework or cache-flag change was applied.

The subsequent browser-free CLI probe sent exactly five sequential document GETs: all returned 200 without redirects and exactly five /en requests appeared in its bounded log. It did not connect an HMR client, so it cannot reproduce or disprove a client-triggered restart loop. No permanent fix is claimed. Browser extensions/automation remain unproven hypotheses, not assigned root causes.

Computer Use stopped on native Chrome because it could not establish the current URL with sufficient confidence. The recovery work uses HTTP/tests/logs only. Do not retry via proxy, alternate automation or security-setting changes. The following checklist is **instructions for the owner, not executed tests**:

1. Run the local production build separately from development, with the existing local API configuration and ADMIN_APP_ORIGIN=http://localhost:3001; from frontend use `npm run build`, then `npm run start -- --port 3001`. Close the test process afterward. Do not share private environment files.
2. In Chrome visit `http://localhost:3001/en`, `/tr`, `/en/projects`, `/en/projects/recomind`. Open DevTools → Lighthouse → Analyze page load/Run audit with Performance, Accessibility, Best Practices and SEO. Repeat three times with consistent device/throttling/cache settings; save reports locally, record cold/warm conditions and LCP/CLS/TBT. Lab scores are not field INP. [Official Lighthouse instructions](https://developer.chrome.com/docs/lighthouse/overview).
3. Repeat public navigation/theme/language/contact validation/404 in Firefox and Safari/WebKit where available. Test widths 320, 390, 768, 1024 and 1440; both themes, 200%/400% zoom, reduced motion, visible focus, overflow and touch targets. Record browser/version and exact failures.
4. Use Tab/Shift+Tab/Enter/Escape for menus, pagination, forms, date/select controls and dialogs; verify trapping and return focus. Use an actual screen reader to check labels, landmarks, errors/status announcements. Automated DOM/contrast tests do not replace this.
5. With an explicitly provisioned disposable admin, check login, mobile sidebar, project/experience/skill/education forms, date persistence, confirm/cancel, and logout/replay. Use only disposable records; do not edit/delete real portfolio content or historical inbox messages. Read inbox only; keep sender details out of screenshots/reports. Remove fixture accounts/sessions afterward.
6. Preserve Console and Network logs locally. Compare a single development tab on `http://localhost:3000/en` with production: distinguish Document reloads, RSC/prefetch requests and API requests; correlate HMR restart payloads and timestamps. A stable production run or restart does not prove a permanent development fix.
