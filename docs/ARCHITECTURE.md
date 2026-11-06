# Architecture

## Current implementation (Phases 1–4)

```mermaid
flowchart LR
  B[Browser] --> N[Next.js App Router :3000]
  N -->|Cached public GET and uncached diagnostics| A[ASP.NET Core API :5080]
  B -->|Public contact POST, explicit CORS| A
  A --> I[Infrastructure: shared Npgsql pool]
  A --> S[Application DTOs / contact service]
  S --> E[Infrastructure: EF Core 10]
  E --> P[(PostgreSQL 17)]
  I -->|SELECT 1 readiness| P
```

Next.js is the public frontend and authenticated admin BFF. Only its server reads `API_INTERNAL_BASE_URL`; database credentials never enter frontend configuration. The browser receives only the non-secret `NEXT_PUBLIC_API_BASE_URL` for contact submissions. `/en` and `/tr` use on-demand ISR; project list queries use cached GETs, and details use ISR. `/api/connectivity` still makes bounded uncached requests only on user action from `/diagnostics`. No application background polling runs. See [FRONTEND.md](FRONTEND.md) for route caching, timeout, localization and interaction decisions.

The API composition root references Application and Infrastructure. Infrastructure references Application, which references Domain. Domain has no external dependencies. Application defines public DTOs, query/persistence contracts and contact validation. Infrastructure implements SQL-backed queries and persistence; no generic repository layer is added.

Infrastructure owns one pooled Npgsql data source shared by EF Core and the existing readiness check. Readiness still executes `SELECT 1`, preserving Phase 1 behavior; it checks connectivity, not migration completeness. EF Core 10.0.12 and Npgsql provider 10.0.3 use a scoped DbContext. Public reads use AsNoTracking, DTO projections, deterministic ordering and bounded project pagination. Project details load their child collections with a bounded split query. No automatic write retries are enabled, avoiding accidental duplicate contact submissions after ambiguous failures.

Phase 5D: detail DTO mapping reuses two lazy immutable compiled expressions (one per locale), removing per-request compilation. This is code reuse, not a new content cache: entities, DbContexts and private responses are never retained by these delegates. Query shape, indexes, API contracts and cache invalidation remain unchanged; measurements and limits are in [PERFORMANCE.md](PERFORMANCE.md).

`/health` returns HTTP 200 for process liveness without touching the database. `/health/ready` returns 200 only after a successful database query; database failure returns 503 with a generic body. `/openapi/v1.json` exists only in Development. Errors use ASP.NET Core problem details; structured JSON logs do not include connection strings. The API requires database configuration at startup but can run while the configured database is unavailable.

CORS allows explicit configured origins with GET/POST and Content-Type, without credentials. Contact POST validates trimmed input, rejects honeypots and oversized requests, limits each direct remote IP to five requests per minute, and acknowledges only successful persistence. Forwarded IP headers are deliberately not trusted; proxy/BFF client identity must be designed during Phase 4/6. A server-to-server BFF call does not need browser CORS. `PORT`, when supplied, binds to all interfaces; native development uses a loopback URL. Local Compose publishes ports on 127.0.0.1 only.

## Schema decisions

The minimum specification is extended with ProjectCategory and ProjectImage to support categories and multiple images without storing binaries. SkillCategory/Skill and ProjectCategory/Project use restricted category deletion. Deleting a project cascades to its images and technologies. Every independently published content entity has IsPublished and SortOrder; private messages and settings have no public read route. Published child records cannot expose an unpublished parent category. A database constraint limits the profile to the known singleton ID.

The schema stores English/Turkish text explicitly, with localized public DTOs selected by `?lang=en|tr`. Project brand names and technology names remain unchanged across languages. Dates carry precision in responses: a first-of-month/year database date represents the supplied month/year, not a fabricated exact day. All audit timestamps use PostgreSQL timestamptz and UTC application values; updates preserve CreatedAt. GPA and user-supplied biographical facts remain editable and require owner review before publication.

Migrations run only through explicit owner commands. `--seed` is an explicit command that opens no HTTP listener and changes no schema. It inserts missing fixed-ID content in a transaction with a PostgreSQL advisory lock, preserves existing records and is safe to rerun. Re-running can restore deleted baseline records; it is not intended as a content-sync job. Initial portfolio-platform content remains a draft because later features are incomplete.

Invalid requests return validation problem details, unknown/unpublished resources return 404, temporary database failures return 503, and unexpected failures return generic 500 responses. EF may wrap transient errors; the handler unwraps those wrappers without exposing driver details or credentials to clients. Standard server diagnostic logs may still include EF SQL/stack traces; sensitive parameter logging is not enabled.

## Local database choices

Compose uses PostgreSQL 17 with a named volume. Phase 3 safely transferred this workspace's native data into the previously empty Docker database and verified all table fingerprints. Docker is now authoritative; the native cluster remains offline as a rollback snapshot, protected by a local runtime marker. See [DATABASE.md](DATABASE.md). Local bootstrap users are cluster owners, acceptable for isolated development; production least-privilege credentials will be addressed in Phase 6.

## Future decisions, not implemented

Vercel → Render → Neon hosting remains planned. Identity, PostgreSQL-backed sessions, CSRF protection and authenticated cache revalidation are already implemented; see the Phase 4 additions below. Phase 5A inspects this architecture without replacing it.

Production hardening and multi-stage images are Phase 6. Current Dockerfiles intentionally use development SDK/tooling images. Do not deploy these images as production artifacts.

Version references: [Next.js installation](https://nextjs.org/docs/app/getting-started/installation), [Npgsql EF Core 10](https://www.npgsql.org/efcore/release-notes/10.0.html), [.NET 10](https://dotnet.microsoft.com/en-us/download/dotnet/10.0). Dependencies resolved for this phase are captured in npm and NuGet lockfiles.
# Phase 4 additions

Identity tables and hashed opaque sessions live in PostgreSQL. Next.js provides a
same-origin BFF with HttpOnly cookies, Origin/custom-header CSRF checks, server-side
page verification and fixed cache invalidation. ASP.NET Core independently enforces
the Administrator policy. Public and admin route groups retain existing URLs while
separating layouts/caching. Details: AUTHENTICATION.md and ADMIN_DASHBOARD.md.
