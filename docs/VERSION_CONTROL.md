# Local version control

Git is initialized at the monorepo root on `main`, with no remotes. The initial
baseline represents the current implementation; Phase 4 acceptance is still pending.
Do not fabricate historical phase commits or describe incomplete verification as complete.

Before each commit: inspect status/diff, run relevant tests, stage intended paths,
review staged names/diff and scan staged content for known private values and secrets.
Use focused Conventional Commits. Report the commit hash and actual working-tree state.
Never push, configure remotes, deploy, rewrite history or discard user changes.

Environment secrets, local database state/dumps, test credentials, tool caches,
dependencies and build artifacts are ignored. Templates contain no secret values.
Migrations, lockfiles, SQL source and intended documentation screenshots remain tracked.
Ignoring a path does not remove already tracked secrets; untrack without deleting the
local file and report any historical exposure. Never automatically rewrite history.

Initial review: 173 staged files checked against locally known private contact values,
database/gateway secrets and retired test credentials; no matches. Common private-key,
GitHub-token and AWS-key patterns had no matches. Three screenshots visually reviewed.
Heuristic candidates were isolated synthetic test fixtures and UI labels, not live
credentials. This targeted scan is not proof against every possible secret format.
Frontend tests rerun: 89/89 passed. Prior Phase 4 build/backend evidence is recorded in
PHASE_4_VERIFICATION.md; those checks were not rerun for ignore/documentation changes.

The owner authorized Abdullah Akdeniz with a GitHub noreply author address, configured
only with `git config --local` in this repository. Global settings, other projects and
remotes must remain untouched. The initial commit records a working baseline, not
full Phase 4 acceptance; subsequent verified changes use focused local commits.
