# Phase 6C-05B-1 authorization and CSRF audit

## Trust boundaries and endpoint inventory

Source review covered Program's Identity/password/lockout configuration,
AdminAuthentication, AdminSessionService, AdminGateway, both admin controllers,
PublicContentController and PortfolioReader, the Next.js catch-all BFF,
admin-server, admin-security and admin-revalidation.

The Administrator policy validates the database-backed bearer session and the
current Identity role. Token hashes, expiration and security stamps are checked
for each authentication. The gateway key protects credential exchange at POST
session. A valid administrator bearer authorizes content operations without
a gateway header. The BFF supplies the gateway only for login and exchanges
its host-only cookie for a backend bearer. The gateway alone grants no content
access.

All paths in the table are under /api/admin on both HTTPS origins, except
refresh, which exists only on the frontend.

| Resource | Source-declared operations |
| --- | --- |
| projects, experiences, education, skills, skill-categories, project-categories, social-links | GET collection, GET id, POST collection, PUT id, DELETE id with version |
| dashboard | GET |
| profile | GET, PUT |
| contact-messages | GET collection, GET id, PATCH id, DELETE id |
| settings | GET, PUT |
| session | POST login, GET current, DELETE logout |
| refresh | POST, frontend only |

The content/session-read matrix has 45 method/path combinations per surface.
It tests anonymous, invalid token, manipulated cookie/token, gateway-only,
non-administrator and expired-session states, plus frontend refresh in each
state. Login and logout have separate credential, gateway and CSRF scenarios.
Every negative state also exercises DELETE session on both surfaces.
Anonymous logout intentionally clears the local cookie through the BFF.
Public health/connectivity endpoints expose health status. Public content
uses published DTOs and project visibility requires both project and category
publication. Contact submission accepts public messages. Inbox reads and
mutations require the Administrator policy.

## CSRF contract and scenarios

The existing design requires exact Origin, X-Admin-Request=1, JSON content type
and acceptable Sec-Fetch-Site. The request header is a fixed marker rather than
a random synchronizer token. Missing Origin is rejected. Missing Sec-Fetch-Site
is accepted only with the other required checks.

Eleven negative variants cover missing/invalid request marker, missing Origin,
cross-origin, null Origin, hostname suffix, trailing slash, cross-site and
same-site fetch metadata, wrong content type, and forged forwarding headers.
Each variant targets project update, inbox mutation, settings, cache refresh
and logout. Positive refresh checks cover same-origin, none and absent
Sec-Fetch-Site with a valid authenticated Origin contract.

## Fixture and evidence boundaries

The existing HTTPS/authentication harness provisions one temporary Identity
administrator through the production CLI. To exercise a valid non-admin
session, the audit removes only that fixture's Administrator membership,
checks live requests and login rejection, then restores membership in finally.
Expiry is temporarily applied only to that fixture's session and restored for
supported logout. Protected content fingerprints are checked after each
negative matrix and after CSRF tests.

A synthetic project's publication flag is temporarily cleared, public API
and localized pages are queried, and the flag is restored. Cache refresh is
used for publication visibility, without outage/recovery scenarios.
The parent harness revokes the session through application logout and removes
the exact fixture user.

This run uses the same offline Release publishing approach as 6C-05A, with
the existing local package cache and .NET 10 production runtime image settings.
HTTP clients validate the disposable certificate. Browser interactions,
provider configuration, restart/recovery, timing attacks and comprehensive
penetration testing are outside the executed scope.

## Reproduction

With the reviewed migration artifact, local API runtime image, frontend
dependencies and explicit REHEARSAL_PROJECT=portfolio-6c-rehearsal, run
`node deploy/rehearsal/guard.mjs start`, then
`node deploy/rehearsal/guard.mjs https-audit-tests`.
Finish with the guard's verify, cleanup and preflight commands.
The Node guard suite includes rejection of missing/development projects for
the new entry point. Ignored local logs retain aggregate test results.

## Findings

- Informational — the gateway is a login credential-exchange boundary. Valid
  administrator sessions authorize API content reads with no gateway, invalid
  gateway or valid gateway headers. Gateway-only requests remain unauthorized.
- Informational — the fixed CSRF marker works together with exact Origin,
  JSON content type and fetch metadata. Tests deliberately send the session
  cookie on hostile-origin requests so rejection does not depend on a client
  cookie jar withholding it.
- Informational — BFF logout may clear its local cookie and acknowledge
  backend 401/403. The API enforces session/role authorization for DELETE.
  Detailed revocation semantics remain in the separately approved next phase.
- Low, rehearsal tooling — the initial 624-request audit passed, but the
  generated API logs exceeded the default subprocess buffer during cleanup.
  The reader now has a bounded 16 MiB buffer. The two remaining peers were
  recovered only after immutable IDs, image/nonce labels, network and database
  marker verification. The final run adds 12 negative-state logout requests.

## Final results

| Evidence | Passed |
| --- | ---: |
| Real HTTPS authorization/CSRF request assertions | 636/636 |
| Real HTTPS authentication/session regression groups | 8/8 |
| Real HTTPS transport/public/privacy regression groups | 30/30 |
| Real PostgreSQL preparation/recovery checks, including one simulated negative identity | 25/25 |
| Automated fixture/configuration/guard tests | 94/94 |
| Application logout and exact temporary-user cleanup checks | 2/2 |

The 636 assertions include 546 content/session-read and refresh denials across
six authorization states, 12 logout checks, one non-admin login rejection,
five gateway/session checks, 55 CSRF denials, three positive origin-contract
requests, four authorized private/project reads, eight unpublished public
API/page checks and two publication cache refreshes. Both localized project
pages and the public API withheld the unpublished project. Protected content
fingerprints matched after every unauthorized matrix and after the restored
publication fixture.

No Critical, High or Medium application vulnerability was confirmed in these
executed scenarios. The Low finding above concerns rehearsal log collection.
The final run successfully collected the larger logs and completed guarded
cleanup. The 27 static client artifacts and HTML/RSC checks included temporary
gateway, account and session values in the privacy scan.

The temporary session was revoked using application logout, the exact
disposable user was removed, and source publication/membership/expiry fixtures
were restored. The verified containers, PostgreSQL volume, bridge, certificates,
source snapshot and newly built API image were removed. Ports 55432, 55443
and 55444 were released. Development public-table fingerprints, three healthy
container identities and six unrelated worktree file hashes matched the
preflight baseline.

Changed files are the rehearsal guard, authentication/HTTPS runners, new
https-audit.mjs, HTTPS guard tests, rehearsal README and this report.
Phase 6C-05B-1 is complete. Session restart/recovery remains for 6C-05B-2.
Proxy rate-limit analysis and the existing open cache-outage finding remain
for 6C-06 and 6C-07 respectively.
