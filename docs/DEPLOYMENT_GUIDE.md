# Manual deployment guide — Phase 6B outline only

**Not yet written or authorized. Do not treat this outline as deployment instructions.** Phase 6A decisions and exact paths are recorded in `DEPLOYMENT_ARCHITECTURE.md`. Phase 6B requires explicit approval; all external operations belong to the owner. Phase 6C rehearsal also needs separate approval.

Every future chapter must contain: purpose, reason, exact reviewed commands/dashboard settings, expected result, common failures, and safe recovery. Commands must reflect this repository and must not embed real secrets.

1. Review conditional Phase 5E/6A acceptance, free-plan eligibility and remaining release checks.
2. Create a GitHub repository manually; review privacy, tracked files and local history first.
3. Configure the owner's intended remote and perform the first push manually.
4. Create a Neon project/database; understand branch and region selection.
5. Configure direct TLS access, runtime versus migration roles and secure secret entry.
6. Back up, review migration SQL, verify target identity and apply migrations manually.
7. Create a Render Free Docker web service using the exact monorepo paths.
8. Configure Render runtime variables, dynamic PORT and health check.
9. Owner deploys the backend; inspect liveness, readiness and sanitized logs.
10. Create a Vercel Hobby project with frontend root and native Next.js runtime.
11. Configure Production environment, public build-time variables and preview isolation.
12. Owner deploys the frontend; confirm build without a live API and runtime recovery.
13. Align stable provider URLs, SITE_URL, CORS, CSRF and BFF origins.
14. Manually provision the real administrator with database target confirmation.
15. Verify HTTPS cookies, login/logout/replay protection and proxy rate-limit behavior.
16. Verify contact submission/persistence and administrator-only sender details.
17. Verify EN/TR content, publish/unpublish, cache invalidation and sitemap privacy.
18. Optionally configure a custom domain; review canonical/origin changes and DNS.
19. Check browser security, accessibility and outstanding cross-browser items.
20. Monitor usage/cold starts/storage/logs; understand free-plan suspension and costs.
21. Practice backup, separate-target restore, application rollback and forward schema repair.
22. Review and optionally activate CI checks, without automatic production deployment.
23. Troubleshoot build, PORT, TLS, CORS, cookie, migration, cache and cold-start failures.

No GitHub repository, hosting resource, production secret, administrator, DNS record or deployment was created while preparing this outline.
