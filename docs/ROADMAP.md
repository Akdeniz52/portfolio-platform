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

## Current scope boundary — 12 November 2026

Phase 5E and Phase 6A are conditionally completed. Phase 6A commits are `309e764` and `abeade4`; see [actual 6A checks](PHASE_6A_VERIFICATION.md). Phase 6B is explicitly authorized and supplies the [Turkish owner deployment guide](DEPLOYMENT_GUIDE.md) with a separate [documentation verification report](PHASE_6B_VERIFICATION.md). No cloud operation, remote change, push, production migration/admin, secret generation or CI activation was performed.

Phase 6C local production rehearsal remains **not authorized**. Provider HTTPS/proxy/IP rate limiting, cold starts, Vercel distributed cache, browser/accessibility gaps, unmeasured Web Vitals and the development dependency findings remain open. The guide documents these gates without marking them solved.

## Historical scope decisions through Phase 5E

Phases 1–4 and the privacy update are implemented. On 5 November the owner explicitly authorized Phase 5A while carrying forward the Phase 4 responsive verification gap. Actual viewport control now works: public pages, admin overview/forms, login and confirmation dialog were checked at 320/375/390/768/1024/1440px, and a mobile navigation defect was fixed. See PHASE_5_VERIFICATION.md for the exact coverage and the unresolved intermittent development reload issue. Historical Phase 4 evidence remains in PHASE_4_VERIFICATION.md.

Phase 5A is the current checkpoint. Phase 5B (security/privacy), 5C (SEO/accessibility/browser compatibility), 5D (performance) and 5E (dependency/final review) each require explicit approval. No later subphase, Phase 6, cloud resource, push or deployment has started.

Subsequent approvals: 5B completed, 5C conditionally accepted with documented browser/accessibility gaps, and 5D explicitly authorized. The Phase 5D measured performance review and focused mapper optimization are recorded in PERFORMANCE.md and PHASE_5_VERIFICATION.md. Phase 5E and Phase 6 still require explicit owner approval. The intermittent development HMR issue and eight moderate development dependency findings remain open; no push or deployment has occurred.

Phase 5E was subsequently authorized on 7 November. Its browser safety interruption and authorized non-browser recovery are recorded in PHASE_5_VERIFICATION.md. Phase 6 readiness is conditional on the retained browser/accessibility/performance verification and documented development risks; Phase 6 itself still requires explicit approval. No browser safety bypass, push, cloud configuration or deployment is authorized by this assessment.
