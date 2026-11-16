# Phase 6C-04A verification

The rehearsal used Node.js 22.14.0 and the installed Next.js 16.4.3. It copied the
current tracked and nonignored untracked frontend files into a fresh directory
under .local and checked the copied source hashes. This included the pending
visual changes and untracked pointer-glow component. Installed dependencies
were copied separately. No local env file or development build was copied.
The normal Next.js configuration and build output layout were used in the snapshot.

The local build uses a reserved HTTPS canonical and admin origin and one
loopback API origin for both server and browser configuration. The production
deployment validator separately checks the required settings with reserved HTTPS
origins. It rejects missing values, credentials in the public URL and the local
API endpoint. The same env was used for build and runtime. The gateway key was
created in memory for the rehearsal and was absent from scanned public artifacts.
The runner binds on loopback, checks the listener PID and stops its own child process.

The offline build and the healthy API scenario have separate runtime caches but
use the same build. The harness first requests the prior offline output after
the API becomes healthy, then runs the healthy checks with pristine build output.
This preserves a record of whether the first recovery request serves stale HTML.

The production API image uses the actual production Dockerfile. Migration setup,
identity checks, credentials and cleanup reuse the rehearsal guards. The isolated
API reads the synthetic profile and project from PostgreSQL. No development
portfolio or administrator data enters the rehearsal database.

## Findings

- With the API unavailable, both locale home pages, project lists and details
  returned 200 with the existing unavailable state. The sitemap returned 500
  and listed no invented project URLs. The expected connection refusal appeared
  in the server log.
- After the API became ready, the first /en request using the offline run's
  cache still returned unavailable HTML with X-Nextjs-Cache: HIT. Recovery timing
  after cache expiration was not measured. This remains a release follow-up.
- The first RSC probe supplied a cache key that Next.js 16 rejected with 307.
  The rehearsal now uses the empty _rsc key appropriate for requests that send
  only the RSC header and checks rejection of an incorrect key separately.

## Results and cleanup

- Next.js production build completed while port 55080 refused connections.
  Type generation, TypeScript and ESLint passed. Vitest passed 119/119 across
  14 files and the deployment environment and guard suite passed 70/70.
- The final live frontend rehearsal passed 25/25 checks. The recovery harness
  passed 25/25 database preparation checks, including a simulated negative
  restore identity check. The full backend test suite was outside this phase.
- The healthy production run returned 200 for both locale home pages, project
  lists and synthetic project details. Unknown paths and an unknown project
  returned 404. Robots, sitemap, canonical and hreflang links, Person and
  CreativeWork JSON-LD, and repeated requests were checked. The healthy server
  log contained no unexpected errors detected by the harness.
- Production HTML, response headers, RSC payloads and static client text bundles
  were checked against the private baseline and temporary gateway value. Admin
  pages redirected to login. The login page retained no-store, noindex and
  frame restrictions. The unauthenticated admin BFF returned 401 without setting
  a session cookie.
- Both listeners were released. The snapshot, disposable containers, volume,
  network and rehearsal image tag were removed. Development BUILD_ID and
  next-env.d.ts checks passed. Development container IDs and states and all
  PostgreSQL public-table fingerprints matched. All three development services
  were healthy after cleanup.

HTTP and JSDOM verified response and serialization behavior. Visual rendering,
real browser hydration, contact submission through browser CORS, full HTTPS
admin sessions and hosted behavior remain outside this run. No proxy or system
certificate work was performed. The next phase can verify HTTPS separately.
