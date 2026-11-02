# Phase 3 file inventory

Historical inventory. The later [privacy update](PRIVACY_UPDATE.md) lists its own changes and archives the old screenshots privately; do not publish those historical captures.

This workspace has no Git repository. This inventory records the phase edits; generated build output, dependency folders and secrets are not source deliverables. No backend application, entity, migration, controller or test contract was changed.

## Added frontend source

- `frontend/src/app/(entry)/layout.tsx`
- `frontend/src/app/(entry)/page.tsx`
- `frontend/src/app/(entry)/diagnostics/page.tsx` — preserves the original connectivity screen.
- `frontend/src/app/[lang]/layout.tsx`
- `frontend/src/app/[lang]/page.tsx`
- `frontend/src/app/[lang]/error.tsx`
- `frontend/src/app/[lang]/not-found.tsx`
- `frontend/src/app/[lang]/projects/page.tsx`
- `frontend/src/app/[lang]/projects/loading.tsx`
- `frontend/src/app/[lang]/projects/[slug]/page.tsx`
- `frontend/src/app/icon.svg`
- `frontend/src/components/architecture-visual.tsx`
- `frontend/src/components/contact-form.tsx`
- `frontend/src/components/content-state.tsx`
- `frontend/src/components/footer.tsx`
- `frontend/src/components/home-sections.tsx`
- `frontend/src/components/navigation.tsx`
- `frontend/src/components/project-card.tsx`
- `frontend/src/components/providers.tsx`
- `frontend/src/components/reveal.tsx`
- `frontend/src/components/social-links.tsx`
- `frontend/src/components/ui/button.tsx`
- `frontend/src/lib/api.ts`
- `frontend/src/lib/contact.ts`
- `frontend/src/lib/i18n.ts`
- `frontend/src/lib/models.ts`
- `frontend/src/lib/project-query.ts`
- `frontend/src/lib/utils.ts`

## Added configuration and tests

- `frontend/components.json`
- `frontend/vitest.config.mts`
- `frontend/tests/setup.ts`
- `frontend/tests/server-only.ts`
- `frontend/tests/api.test.ts`
- `frontend/tests/contact.test.ts`
- `frontend/tests/contact-form.test.tsx`
- `frontend/tests/content.test.tsx`
- `frontend/tests/navigation.test.tsx`
- `scripts/database-fingerprint.sql`
- `scripts/test-frontend-http.mjs`
- `scripts/test-frontend-outage.mjs`

## Modified source/configuration

- `frontend/src/app/globals.css` — complete responsive design system.
- `frontend/package.json`, `frontend/package-lock.json` — compatible UI, form, animation, test and formatting dependencies/scripts.
- `frontend/.env.example` — public browser API origin.
- `docker-compose.yml` — browser API environment value for local contact requests.
- `scripts/Start-LocalPostgres.ps1` — guard against opening the stale native database after Docker migration.
- `scripts/smoke-test.mjs` — diagnostic page moved to `/diagnostics`; connectivity assertions preserved.
- Existing connectivity component and API route files were formatted; their behavior remains unchanged.

The old `frontend/src/app/layout.tsx` and `frontend/src/app/page.tsx` were replaced by route-group/localized layouts and pages. The diagnostic functionality remains available.

## Documentation and visual evidence

Added: `docs/FRONTEND.md`, `docs/PHASE_3_FILES.md`, `docs/PHASE_3_VERIFICATION.md` and `docs/screenshots/phase-3-*.png`.

Updated: `README.md`, `docs/ARCHITECTURE.md`, `docs/DATABASE.md`, `docs/ROADMAP.md`, `docs/TROUBLESHOOTING.md`.

Local ignored state includes `frontend/.env.local`, `.local/database-runtime`, backup dumps, fingerprints and verification logs. Credentials are never included in this inventory. Historical Phase 1/2 reports and the Phase 2 backup remain preserved.
