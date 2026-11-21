# Phase 6C-07B-2C — integrated cache security verification

Baseline: `faf7d91` (2B), building on `c9a3275` (2A). Testing only; no production
application/cache/authentication code is changed. No 07C or release acceptance.

## Harness changes

The existing identity-guarded `https-cache-secure-tests` now builds the current
Next.js source with its verified API peer stopped, probes the first offline
runtime, starts another frontend process while offline, and recovers the API
without rebuilding/restarting that process. Seven routes are probed concurrently
per cold state. Build/runtime artifact inspection verifies no persistent project
DTOs/locale HTML and retained safe profile revalidate=300 after recovery.

The authenticated publication lifecycle then runs on the warmed runtime. Each
state includes concurrent conditional HTML/sitemap and RSC/prefetch requests in
addition to full HTML, RSC, HEAD and parallel XML checks. Prior ETags are reused
when available; otherwise a deliberately nonmatching validator is sent. Withdrawn
responses must not return 304 or content/links/metadata from the prior publication.
Requested slugs echoed solely as caller-supplied RSC routing context are not
treated as project data; content-derived links and structured metadata are checked
separately. Extra post-outage recovery states run before any frontend restart.
The exact locale-switch anchor inside the header is also caller-derived: existing
`navigation.tsx` constructs it from `usePathname()` even for unknown slugs. Only
that element, counterpart locale/hreflang and exact requested detail path are
allowlisted; cards, arbitrary anchors, canonical/alternate metadata and JSON-LD
remain rejected. Unit cases reject the same anchor on the wrong path or outside
the header structure.

Only independently inspected rehearsal peers may be stopped/restarted; all
mutations retain actual PostgreSQL marker verification. Docker StartedAt values
are included with artifact diagnostics to distinguish fresh runtime initializations.

## Verification

Original guard/parser baseline: 94/94; extended suite: 95/95. The added unit case
rejects stale descriptions, content-derived URLs/canonical/JSON-LD, shared-cache
headers, withdrawn 304 reuse, and uncontrolled sitemap 500.
Full frontend suite: 176/176 (15 files); TypeScript `tsc --noEmit` and ESLint
passed. Nonfatal JSDOM document-navigation diagnostics were emitted. These are
unit/mock/static checks, not proof of production cache behavior.

Negative control: the current five API unit tests targeted a local copy of
`62152ef:frontend/src/lib/api.ts`, whose source matched that commit. Result:
**2 failed / 3 passed**, as expected for the fresh-cache assertions. This is a
unit-level control; the earlier 07A real Docker disclosures are historical
evidence, not a freshly rerun old Docker build in this task.

The first real attempt passed offline build (zero public API requests and no
project/HTML artifacts), then failed the overbroad URL detector on cold detail
navigation. It is retained in `.local/phase6c07b2c-attempt1.log` and its frontend
log. Peers/keys were removed by the harness. Guard verify/cleanup/preflight then
removed the verified disposable database before a fresh retry. The assertion
was narrowed using the actual source navigation contract, without modifying app
code; 95/95 guard/boundary tests passed again. Concurrent probes now settle before
propagating a failure so lifecycle cleanup cannot race still-pending reads.

Focused backend integration regressions: **40/40**, no failures/skips, covering
PrivacyTests, PublicApiTests and LoginPreAuthenticationTests. Each mutable test
used its own disposable database, created only after Docker identity and the
actual connected PostgreSQL marker were verified. Local
evidence uses `.local/phase6c07b2c-*`; no raw
tokens, private records, TLS keys or credentials belong in this report/commit.

Changed files: `deploy/rehearsal/https-cache-investigation.mjs`, its test file,
`deploy/rehearsal/https-rehearsal.mjs`, `deploy/rehearsal/README.md`, this report.

## Integrated real production result

The final guarded HTTPS harness printed success after completing authentication,
publication, privacy and peer cleanup. The outer PowerShell retry loop then
returned exit 1 solely because `*>` was not attached to an executable command;
this was a log-capture error after successful tests, not a successful wrapper exit.
Its complete terminal output was preserved as
`.local/phase6c07b2c-retry-captured.log` and copied to the final `real.log`.
A separate original guard `verify` passed before backend regressions. No additional
full rehearsal was claimed or required to fix log capture.

- **25/25** real disposable database preparation/recovery checks.
- **8/8** real HTTPS authentication checks; **30/30** transport/public checks.
- **148/148** logged security observations, including robots; zero false results.
- **91** primary route observations (21 cold plus 70 warm/lifecycle).
- **140** additional conditional/prefetch responses across ten warm states.
- **30** additional parallel sitemap reads, validating XML, 200/503, EN/TR
  locations and browser/CDN no-store headers. These are blocking assertions,
  not additional cases in the 148 logged count.

All project-bearing HTML/RSC/HEAD responses were no-store without shared TTL/SWR;
all measured sitemaps were 200 current XML or 503 generic location-free errors.
No withdrawn title, descriptions, summaries, draft sentinel or content-derived
project URL appeared. Whole HTML includes metadata and streamed fragments.
Direct backend unpublished detail was 404; streamed frontend not-found/unavailable
responses can be 200 without project content. No production status redesign.

No ETags were emitted in the measured primary responses. Conditional tests
therefore used a deliberately nonmatching If-None-Match plus If-Modified-Since;
withdrawn responses never returned 304. This does not prove a hosted CDN's
handling of validators from earlier deployments.

Eleven artifact snapshots contained zero locale HTML/project-tagged FETCH entries.
Safe profile FETCH entries retained revalidate=300. Profile content remained
available in the first warm outage and the post-restart outage; explicit
invalidation/failed reads can still produce unavailable safe-content UI. No new
timed 300-second expiry experiment or blanket availability guarantee is claimed.
Authenticated refresh succeeded; anonymous refresh was 401 and missing CSRF was
403. Contact validation stored no message; private inbox was not served anonymously.

## Outage/recovery matrix

| Scenario | Observed response / boundary |
|---|---|
| A — API offline during fresh build | Build/start succeeded; zero public API requests, no locale HTML/project DTO artifacts. |
| B — First runtime offline | EN/TR home/list/detail 200 unavailable without project data; sitemap 503/no-store. |
| C — Publication/unpublication | Published HTML/RSC/metadata and sitemap URLs visible; authenticated withdrawal removes content/URLs; direct API detail 404. |
| D — Withdrawal then outage | No prior content; no-store unavailable HTML and 503 sitemap. |
| E — Restart while offline | No old project HTML/RSC/metadata/URLs; no-store unavailable pages and sitemap 503. |
| F — Recovery without frontend restart | Cold runtime immediately returned current published HTML and XML; warm runtime retained withdrawal before republication. |
| G — Recovery after frontend restart | Same offline-started process returned current withdrawal state on API recovery; another frontend restart also retained it. Sitemap 200; republication restored visibility. |
| H — Concurrent reads | Seven concurrent cold routes per state; 140 warm conditional/prefetch responses and 30 parallel sitemap reads passed in outage/recovery and healthy states. |
| I — Independently initialized processes | Four distinct Docker StartedAt values, sequential Node processes in one verified container with the same build/cache filesystem. No simultaneous origins tested. |

The cold recovery reused build hash
`8635b75e663a2af5a201533d778e349d3fe5942ee53a0c10d36eb1e097fa642c`.
Real robots.txt returned 200 with the expected HTTPS sitemap reference.
All four runtime initializations and ten warm states reused that same build hash;
no recovery rebuild occurred. Release backend/runtime-image build and Linux
Next.js 16.4.3 production build/start succeeded, with Cache Components disabled.
The current working-tree frontend snapshot included the preserved unrelated WIP;
this is not acceptance of a clean release artifact.

## Cleanup and acceptance

The runner revoked temporary sessions, removed its temporary administrator,
restored fixtures, checked contact/admin baselines, removed verified HTTPS peers
and TLS keys, and verified the frontend snapshot remained unchanged. Original
guard verify/cleanup/preflight passed. The owned API image and build context
were removed after ID/attachment/path checks. Ports 55432/55443/55444 were free.
All six unrelated WIP hashes matched the preserved baseline; they remain unstaged.

Development container IDs/states and volume name/CreatedAt/Mountpoint matched
the before snapshots. All three development containers remained stopped. No
development database, messages, users or backups were targeted; row-level data
comparison was unavailable and is not claimed. Local evidence:
`phase6c07b2c-{containers,volume}-{before,after}.txt` and
`phase6c07b2c-cleanup.log` under `.local`.

Primary evidence: `.local/phase6c07b2c-real.log`, the extracted
`.local/phase6c07b2c-measurements.jsonl` (only the final retry), unit/static logs,
`.local/phase6c07b2c-backend.log`, `.local/test-results/phase6c07b2c.trx`, and
the separately retained failed first attempt. No failed attempt is counted as a
successful run. The expected old-code negative-control failures are not current
application test failures. No application Critical/High disclosure was confirmed.

**Local 6C-07B-2C acceptance met**, subject to the boundaries below. Ready for
separately authorized 6C-07C, which was not started. No final release acceptance,
push, deployment or cloud resources. A local scoped commit follows staged diff
and secret/privacy checks; its hash is reported to the owner.

## Limits

Fresh server responses are tested. Previously downloaded browser HTML/RSC,
back/forward state, search indexes and third-party copies cannot be recalled.
Sequential independently initialized Node processes reuse the same local build/
cache filesystem. This is not a simultaneous multi-origin deployment or evidence
of Vercel/Render/CDN distributed-cache behavior. No cloud resources are used.
In-flight reads begun before an unpublication commit may overlap it; the security
contract concerns requests initiated after its acknowledgement.

Development resources must retain their initial state. If development PostgreSQL
is stopped, no row-level fingerprint or health check is claimed; container and
volume identity/state comparison supplies only the evidence actually available.
