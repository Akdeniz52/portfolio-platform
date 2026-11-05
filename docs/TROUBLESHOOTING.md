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
  instrumentation; it restores the profile and stops the child in `finally`.
  Never run concurrent profile edits during this test or deploy its local artifacts.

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
