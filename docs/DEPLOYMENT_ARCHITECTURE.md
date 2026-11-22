# Phase 6A — deployment configuration decisions

Prepared 9 November 2026. This is configuration design, not the Phase 6B tutorial or approval to deploy. Only local validation was authorized. See `PHASE_6A_VERIFICATION.md` for executed checks and remaining limitations.

12 November documentation update: the separately authorized Turkish [Phase 6B guide](DEPLOYMENT_GUIDE.md) now expands the owner workflow. No infrastructure/source changes accompany it. The guide makes the empty-profile seed prerequisite explicit, distinguishes inactive CI PR/manual triggers from push deployments, and uses EF `--no-transactions` SQL with psql `--single-transaction` to avoid nested transaction boundaries. The earlier 6A SQL artifact is not the input for that revised owner procedure. Cloud execution and proxy rate-limit fairness remain unverified.

## Topology and exact project paths

Browser → Vercel Next.js → Render ASP.NET Core → Neon PostgreSQL. The public contact form calls Render directly; administrator requests use the same-origin Next.js BFF. No shared cookie domain, custom domain, Redis, worker, cron or paid storage is required by the code.

| Target | Configuration |
| --- | --- |
| Vercel | Root Directory `frontend`; Next.js framework; Node 22; `frontend/vercel.json` runs `npm ci`, then deployment environment preflight and `npm run build`; default Next.js output |
| Render | Docker runtime; Root Directory `backend`; Dockerfile Path `Dockerfile.production`; Docker Build Context Directory `.` relative to that root; Docker Command left unset; health path `/health` |
| Equivalent local image build from repo root | `docker build -f backend/Dockerfile.production -t portfolio-api:phase6a backend` |
| EF tools | Work from `backend`; project `src/Portfolio.Infrastructure`, startup project `src/Portfolio.Api`; pinned tool `.config/dotnet-tools.json` |
| CI | Inactive `deploy/templates/ci.yml`, outside `.github/workflows`; owner must review and copy later |

Render paths are relative to its configured root; do not combine root `backend` with Dockerfile `backend/Dockerfile.production`. [Render monorepo documentation](https://render.com/docs/monorepo-support) and [Docker documentation](https://render.com/docs/docker).

## Backend runtime

Development Dockerfiles and Compose remain unchanged. A separate multi-stage production Dockerfile restores locked packages and publishes Release with the .NET 10 SDK, then copies only published output into ASP.NET 10. Runtime is non-root, contains no SDK/curl/test tools, and removes development appsettings. Private local appsettings, credentials and backups are excluded by `.dockerignore`. No secret build arguments or environment values are baked into the image.

Existing `Program.cs` consumes `PORT`, rejects invalid values and binds `http://0.0.0.0:<PORT>`. Image `ASPNETCORE_HTTP_PORTS=8080` provides the fallback without PORT. `EXPOSE` is documentation, not a fixed Render port. The exec-form entrypoint lets SIGTERM reach .NET directly. [Render port contract](https://render.com/docs/web-services#port-binding).

`/health` checks process liveness without touching PostgreSQL. `/health/ready` executes a small database check and returns sanitized ready/unavailable responses; it does not prove that all migrations are installed. Use liveness for Render's routine health check to avoid continuously waking Neon. Check readiness and migration state explicitly during owner verification. Startup never seeds, migrates or creates an administrator.

Production now rejects missing/short `AdminGateway__Key`, missing CORS origins and loopback/insecure CORS origins. Connection configuration is required already. TLS options are provided in the production template; the application still permits non-TLS local PostgreSQL for local production-mode tests. Do not infer that parsing a connection string verifies a remote certificate.

## Environment contract

Templates contain placeholders only; they are not automatically loaded. Owner supplies real values manually in provider settings. No actual production key was created.

| Variable | Requirement and scope | Exposure / timing |
| --- | --- | --- |
| `ASPNETCORE_ENVIRONMENT` | Backend: `Production` (also image default) | Nonsecret, runtime |
| `PORT` | Backend: supplied by Render; optional locally | Nonsecret, runtime |
| `ASPNETCORE_HTTP_PORTS` | Image fallback `8080`; no dashboard override needed | Nonsecret, runtime |
| `ConnectionStrings__DefaultConnection` | Backend: complete Npgsql connection string | Secret, backend runtime; separately supplied for owner migration/provisioning |
| `AdminGateway__Key` | Backend: random key of at least 64 characters | Secret, runtime |
| `AllowedOrigins__0` | Backend: exact stable Vercel HTTPS origin, no slash; additional explicit origins use numbered entries only when deliberately approved | Public value, runtime |
| `SITE_URL` | Frontend deployment: stable public HTTPS origin | Server variable producing public metadata; build + runtime |
| `ADMIN_APP_ORIGIN` | Frontend deployment: same exact origin as SITE_URL | Server variable, nonsecret; preflight at build, cookie/CSRF at runtime |
| `API_INTERNAL_BASE_URL` | Frontend: Render HTTPS origin | Server variable, nonsecret; build configuration + runtime fetches |
| `NEXT_PUBLIC_API_BASE_URL` | Frontend: same Render origin | Public browser value, frozen at build; rebuild after changing |
| `ADMIN_GATEWAY_KEY` | Frontend: same value as backend gateway | Server-only secret; preflight at build, BFF login at runtime |
| `ADMIN_CLIENT_INGRESS` | BFF: omit/use `unknown` until actual ingress verification; `vercel` requires platform `VERCEL=1`, `VERCEL_ENV=production` | Nonsecret, build/runtime; flags alone do not prove trust |
| `ForwardedProxy__KnownProxies__*`, `ForwardedProxy__AllowedHosts__*` | API: optional exact peer IPs and DNS hosts supplied together; default disabled | Nonsecret, runtime; no assumed provider IP/network |
| `NEXT_TELEMETRY_DISABLED` | Optional frontend preference | Nonsecret, build/runtime |

Local `.env.example` and `frontend/.env.example` remain the local contracts (`POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_PORT`, `API_PORT`, `FRONTEND_PORT`, local `ADMIN_GATEWAY_KEY`). They must not be copied as production settings. Private `.env`, `.env.local` and backups remain ignored.

There is no JWT/session signing key, cookie encryption key or separate revalidation secret. The optional forwarding settings above are real application configuration, not a blanket trust switch. Never prefix gateway/database credentials with `NEXT_PUBLIC_`. Preview deployments must not receive production credentials; configure a separate reviewed environment or let the preflight refuse the build. Changing origins requires corresponding CORS, canonical and BFF changes; arbitrary preview URLs are not automatically trusted.

## Vercel execution and caching

Use native Next.js deployment, not static export or the development frontend Dockerfile. Server Components, route handlers, BFF and on-demand generation require a server runtime. `vercel.json` performs a no-network environment preflight, rejects missing/insecure/placeholder origins and checks canonical/admin and server/browser API consistency. Generic `npm run build` remains usable for local production-mode tests.

Project-bearing pages and metadata establish request-time boundaries using `connection()`; home/detail static-parameter and ISR declarations were removed in 6C-07B-2A. A missing/asleep backend does not need to break the build. Runtime project reads fail closed rather than reviving cached content. Verify the exact Next.js version with Vercel's build system during the owner's deployment. [Next.js on Vercel](https://vercel.com/docs/frameworks/full-stack/nextjs), [project configuration](https://vercel.com/docs/project-configuration).

Only safe non-project readers retain the approximately 300-second cache. Projects bypass `unstable_cache` entirely, including 404s; React deduplication is request-local. Project-bearing HTML/RSC and public project API responses carry no-store/CDN directives. Admin reads use no-store. Authorized mutations expire tags/layouts as a freshness optimization, not publication authority. Dynamic `/sitemap.xml/route.ts` returns complete current XML 200, generic dependency/data failure 503 or configuration failure 500, all no-store. Streaming unavailable/not-found pages may be 200 without project data. No unauthenticated invalidation endpoint or background poller was added. Hosted cache behavior, old deployment objects and conditional requests still require owner verification; see the current Turkish guide §11.4.

## Neon and migrations

Use the actual `ConnectionStrings__DefaultConnection` variable, never a browser variable. For this one small API, the initial template uses the **direct Neon hostname** plus the existing shared Npgsql pool: max 10, min 0, idle lifetime 60 seconds, prune interval 10 seconds, connect timeout 15 seconds, command timeout 30 seconds. No additional pool manager or always-on connection is introduced. These are conservative application choices, not provider quotas. Scale-to-zero reconnect latency and concurrency must be measured later. Public fetch timeout remains 12 seconds and BFF timeout 45 seconds; a cold service can exceed those budgets.

Template TLS is `SSL Mode=VerifyFull;Channel Binding=Require`, with parameter/error detail logging disabled. The Neon .NET guide supports Npgsql key/value strings and certificate verification. Do not paste a `postgresql://...` URI directly into Npgsql: select the provider's .NET format, or decode URI username/password/database individually and assign them to `NpgsqlConnectionStringBuilder` properties before obtaining `ConnectionString`. A builder handles semicolons and quoting; do not concatenate raw decoded passwords or paste credentials in command history. Do not print the converted string. [Neon .NET guide](https://neon.com/docs/guides/dotnet-npgsql), [Npgsql parameters](https://www.npgsql.org/doc/connection-string-parameters.html).

Direct connections also avoid PgBouncer transaction-mode session restrictions for migrations, backups and the existing advisory-lock seeder. Runtime pooled Neon endpoints can be evaluated later, without changing the Npgsql max pool size; migration/backup/provisioning use the direct endpoint. [Neon pooling restrictions](https://neon.com/docs/connect/connection-pooling).

Prepared owner-only migration workflow (execution instructions will be expanded in 6B):

1. Select and verify the Neon project/branch, direct hostname and database. Use a dedicated schema-owner migration credential; runtime credentials should have only required data permissions. Never run the local `Invoke-LocalDatabase.ps1` against an assumed production target: it explicitly loads local configuration.
2. Before changing valuable data, create a private `pg_dump -Fc` using a direct connection and password prompt/secure environment. Verify `pg_restore --list`, then rehearse restoration into a separate disposable database. Provider restore retention is not a substitute for an owner-held backup.
3. Restore the pinned EF tool and generate an idempotent SQL artifact from the unchanged migrations. Reviewed local command, from `backend`: `dotnet ef migrations script --idempotent --configuration Release --project src/Portfolio.Infrastructure --startup-project src/Portfolio.Api --output ../.local/phase6a-migrations.sql`. This writes SQL only; the design-time connection can be an unavailable local endpoint.
4. Review SQL, migration history, target identity and backup. Owner later applies the reviewed file using a direct PostgreSQL connection with stop-on-error and a single transaction, with no concurrent migration executor. Confirm `current_database()`, `current_user` and expected host before execution; keep passwords out of arguments/logs. Explicit initial seeding, if desired, is a separate owner decision, never startup behavior.
5. On failure, stop rollout; inspect migration history and the failed statement. Do not reset/drop the database or blindly run Down migrations. Prefer a reviewed forward fix; restore a backup only into a separate target, validate privacy/data, then deliberately switch after review. An application rollback does not undo schema changes.

No bundle is needed for this review-gated SQL workflow; production image intentionally has no EF tools. Existing migration files and snapshot are unchanged. [Microsoft migration deployment guidance](https://learn.microsoft.com/en-us/ef/core/managing-schemas/migrations/applying).

## Authentication, provisioning and proxies

Browser cookies belong only to the Vercel host: `__Host-portfolio-admin`, Secure, HttpOnly, SameSite=Strict, Path=/, no Domain. BFF sends the opaque token as a bearer token to Render; the API does not require cross-domain browser cookies. Only token hashes, expiry and security stamps are stored in PostgreSQL; sessions expire after eight hours. Existing logout, revocation, role checks and restart persistence are retained. No ephemeral container key ring is involved in this session protocol.

CSRF checks require exact `ADMIN_APP_ORIGIN`, JSON content type, admin request header and acceptable fetch-site metadata. Redirects stay within the locale admin path. Gateway key protects server-to-server login and is not a replacement for per-request authorization. Admin cache exclusion, noindex/nofollow, frame denial and nosniff headers remain unchanged. Public profile DTOs omit private contact fields; sender data requires administrator authorization.

`scripts/Provision-Administrator.ps1` is explicitly LOCAL: it loads local `.env`, displays the local database target and selects Development only for that child process. Production provisioning must use the published `dotnet Portfolio.Api.dll --provision-admin` CLI from an owner-controlled machine/container with separately supplied production environment. In Production the CLI now displays its parsed server/database and requires exact typed confirmation **before reading credentials or accessing the database**. Password input is hidden interactively; do not pipe/store real credentials in scripts. Identity creates user and role transactionally, rejects an existing email, and never writes public profile fields. No production or temporary test administrator was provisioned in 6A.

TLS terminates at the provider. Cookie security/CSRF use the configured HTTPS origin. Optional forwarding accepts one symmetric hop from exact peers/hosts only, clearing default network/loopback trust; automatic broad trust is rejected. Contact remains 5/minute by resulting remote IP. Login now uses gateway-validated BFF HMAC attribution with client/unknown 15/minute, fixed rejection partitions and aggregate 60/minute; client rejection precedes aggregate acquisition. Quotas are process-local fixed windows and reset on restart. Gateway-only requests never authorize admin content. These boundaries passed local 6C-06B verification; actual Vercel ingress, Render peers, contact fairness and multi-instance behavior remain owner checks. Do not invent provider IP ranges or enable trusted attribution from env flags alone. Guide §11.3 defines the contract and official references.

## Free-plan and resource constraints

The $0 target is conditional on eligibility and actual usage. Vercel Hobby is restricted to personal, non-commercial use and has usage limits; the owner must assess the portfolio's actual use. [Vercel Hobby](https://vercel.com/docs/plans/hobby).

Render Free sleeps after inactivity, can take about a minute to resume, loses local filesystem changes, and lacks shell/one-off job access. Keep sessions/messages/database state in Neon, not container files. Its documentation discourages Free for production applications; bandwidth/build/instance usage and unusually high external-database traffic can cause suspension or charges depending on account settings. This design cannot promise production uptime or a $0 bill. No keep-alive service is proposed. [Render Free limitations](https://render.com/docs/free).

Neon Free has compute, storage, connection/transfer and recovery constraints, including scale-to-zero and limited restore history. Monitor current plan limits and database growth; don't assume indefinite backups or unlimited connections. Recheck terms at deployment; no account settings were inspected. [Neon plans](https://neon.com/docs/introduction/plans).

Local measurements are in the verification report. There are no new background services or local persistent uploads. Existing static images/fonts travel with the frontend; links to assets remain subject to the existing public URL/privacy policy. Real Render memory, Neon wake-up latency and Vercel function usage are unmeasured.

## Optional CI and activation boundary

`deploy/templates/ci.yml` is deliberately inactive. It uses read-only repository permission, no persisted checkout credential, no production secrets and no deployment steps. Backend tests create/drop only randomly named databases on disposable loopback PostgreSQL 17. Frontend installs locked dependencies, checks deployment configuration, types, lint, tests and an API-independent build. The owner may later review and copy it to `.github/workflows/ci.yml`; that is not done in 6A.

Action majors were checked against official repositories: [checkout v7](https://github.com/actions/checkout), [setup-node v7](https://github.com/actions/setup-node), [setup-dotnet v6](https://github.com/actions/setup-dotnet). Hosted execution is not verified; recheck versions/runner requirements and optionally pin reviewed immutable SHAs before activation. No workflow or provider integration was enabled.
