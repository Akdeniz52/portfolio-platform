# Development roadmap

The owner's latest six-phase protocol overrides the seven-phase ordering in the original specification. Every phase requires explicit approval before the next starts. No remote repository, push, hosting resource, deployment, or active CI workflow is authorized.

| Phase | Scope | Acceptance gate |
| --- | --- | --- |
| 1 — Foundation | Monorepo, Next.js App Router/TypeScript/Tailwind, four .NET 10 projects, local PostgreSQL, local Compose, configuration, real connectivity diagnostics | Frontend and backend build; local requests reach the database; failure states remain truthful; local Compose starts all three services with a persistent DB volume; setup and results documented |
| 2 — Database and public backend | EF Core 10/Npgsql provider, entity mappings, relationships/indexes/constraints, explicit migrations, verified bilingual seed content, DTOs/services, public REST API, contact persistence/validation/rate limiting/honeypot, backend tests | Migrations apply to a real PostgreSQL database; public APIs enforce publishing rules; validated messages persist; invalid input and outages return correct errors |
| 3 — Public frontend | Premium responsive design, shadcn/ui, Motion/reduced motion, Lucide, React Hook Form/Zod, public pages/project details, /en and /tr, theme persistence, real API integration, accessible loading/error states | Mobile and desktop flows work with actual persisted content; both languages and themes work; contact form confirms persistence; no fabricated links, assets, metrics, or functionality |
| 4 — Secure administration | ASP.NET Core Identity, safe administrator provisioning, no public registration, API authorization, Next.js BFF sessions/HttpOnly cookies, CSRF, lockout/rate limits, dashboard/CRUD/messages/settings, publishing and secure cache revalidation | Unauthorized requests fail; login/logout/session expiry work; CRUD persists and refreshes public content; revalidation failures are reported separately |
| 5 — Quality and optimization | Integration/E2E tests, security review, localized metadata/SEO, static rendering/ISR, outage/cold-start resilience, database/query and frontend performance, bug fixes | Essential journeys pass; cached public content and writes handle backend outages honestly; identified security/performance issues fixed and residual limits documented |
| 6 — Manual deployment preparation | Production Dockerfiles, dynamic port verification, Vercel/Render/Neon environment settings, inactive CI/CD templates, deployment/troubleshooting/cost guides and conceptual VPS migration | Production builds/configurations verified locally where possible; owner can follow detailed manual instructions; current provider limits/eligibility checked against official sources; nothing deployed |

## Requirements carried forward

- Public content includes Profile, Experience, Education, SkillCategory, Skill, Project, ProjectTechnology, SocialLink and SiteSetting; ContactMessage is private. Identity storage is introduced with authentication in Phase 4. Schema and design refinements must be explained before implementation.
- Initial profile facts come from the supplied specification. GPA, employment end dates, translations, URLs, media and project claims remain editable. Do not mark the university role as ongoing without confirmation.
- Project categories, multiple images and detailed architecture/challenges need representation when finalizing the Phase 2 schema; the specification's minimum entity list does not fully express these content requirements.
- Authentication tokens must never be exposed to browser JavaScript/localStorage. API authorization is mandatory even with the BFF.
- Contact submissions save to PostgreSQL; email delivery is optional. Persistent backend uploads are excluded from the MVP; verified assets live in frontend source and database URLs.
- Production schema changes are owner-initiated, never automatic application startup migrations.
- Public caching must reduce Render calls and recover after admin edits. No keep-alive polling to circumvent free-tier sleep behavior.
- Hosting targets are Vercel Hobby, Render Free and Neon Free, subject to provider eligibility/limits at deployment time. No guaranteed permanent free hosting.

## Current scope boundary

Phases 1–3 and the privacy update are implemented. Phase 4 authentication, BFF and admin CRUD are implemented. Essential browser CRUD and production runtime cache-failure recovery were verified on 3–4 November; the actual mobile/tablet admin matrix remains blocked by browser tooling, so final acceptance is pending. See PHASE_4_VERIFICATION.md for evidence and limitations. Phase 5 and Phase 6 require separate approval. No cloud resources or deployment are authorized.
