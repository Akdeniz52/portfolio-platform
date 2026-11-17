# Phase 6C-05B-2 session lifecycle

## Source contract

Reviewed AdminSessionService, AdminSession schema, Identity configuration,
AdminAuthentication, AdminSessionController, the Next.js BFF and existing
6C-05A/05B-1 reports. Tokens are opaque, randomly generated and stored only as
SHA-256 hashes. Every request validates the database row, expiry, security stamp,
Identity lockout and current Administrator role. Expiry is a fixed eight hours
from creation. Reads do not renew it. Login removes expired rows.

Logout deletes the selected session. Separate browser sessions remain independent.
Identity account lockout denies every current session while locked. There is no
global-session-revocation endpoint in the application. This rehearsal uses only
the temporary user's lockout field to exercise account disabling.

## Execution design

The existing isolated production HTTPS harness provisions the disposable user
through the real Identity CLI, validates TLS with an explicit disposable CA,
and supplies an actual BFF cookie backed by PostgreSQL. Every SQL mutation
revalidates Docker peers and the connected database marker. Restart uses captured
immutable container IDs with independent env/image/labels/network checks before
stop and start. The frontend reruns next start against its existing production
build, retaining the cookie at the client and session state in PostgreSQL.
The exact proxy-trust/upstream IP must match after restart.

The same local offline Release publish and .NET 10 runtime packaging as 6C-05A
is used. No application auth policy is changed. Rehearsal connection timeouts
are shortened for deterministic database-outage responses. A normal marker
query precedes pause. Docker identities, labels, mounts, volume and network
remain checked during pause. A finally block unpauses the captured PostgreSQL
ID and rechecks the live marker and readiness after recovery.

The first attempt used a two-second SQL command timeout and stopped on a
normal login's expired-session cleanup query after 2.5 seconds. This was an
overly tight rehearsal setting. The final setting is a ten-second command
timeout with a three-second connection timeout and one-second cancellation
timeout. The first attempt's user/session and application peers were cleaned
and a fresh guarded database was used for the retry.

## Covered scenarios

- API and frontend restart preserve the original session row, expiry and access.
  Invalid, expired and revoked tokens remain rejected, and CSRF checks remain.
- The stored CreatedAt/ExpiresAt interval is eight hours. Temporarily expiring
  the exact fixture row rejects both BFF and API requests. Original expiry is
  restored for supported cleanup. No global clock change or eight-hour wait.
- Two simultaneous sessions coexist. Concurrent logout of the second session
  revokes it and leaves the original authorized. Reusing the old cookie/bearer
  is rejected. Extra sessions are revoked through application mechanisms.
- Temporarily locking the disposable account denies both BFF and API access.
- A real PostgreSQL pause denies protected access with sanitized failure
  responses. Recovery preserves the original row and session count. Previously
  expired and revoked tokens remain rejected.
- After recovery, anonymous inbox access, gateway-free login and unauthenticated
  cache refresh remain denied. Existing TLS/cookie/privacy tests also execute.

Run with explicit REHEARSAL_PROJECT=portfolio-6c-rehearsal and guard commands
start, https-lifecycle-tests, verify, cleanup and preflight. Guard regression
tests include rejection of absent/development projects for the new command.

HTTP-client results do not establish browser UI or hosted-provider behavior.
This phase covers restarting the same containers with the same settings.
Cross-host replacement, provider IP changes and global account revocation UX
remain outside this rehearsal. Cache-outage investigation remains open for 6C-07.

## Final evidence

| Executed suite | Pass | Fail | Skip |
| --- | ---: | ---: | ---: |
| Real HTTPS lifecycle scenario groups | 7 | 0 | 0 |
| Real HTTPS authentication/session regression groups | 8 | 0 | 0 |
| Real HTTPS transport/public/privacy regression groups | 30 | 0 | 0 |
| Disposable PostgreSQL preparation/recovery checks | 25 | 0 | 0 |
| Automated fixture/configuration/guard tests | 96 | 0 | 0 |
| Parent application logout and exact-user cleanup checks | 2 | 0 | 0 |

The lifecycle checks use real container stop/start and real PostgreSQL pause,
with HTTPS API and BFF requests after each transition. Expiry and Identity
lockout are controlled changes to the disposable fixture row. The database
recovery suite contains one simulated invalid restore identity check, as in
earlier phases. The automated guard tests use fixtures and rejected CLI
invocations. These counts are scenario/assertion groups, not a count of all
individual HTTP requests within each group.

The final run preserved the original session JSON row across API restart,
frontend restart and database pause/recovery. Original CreatedAt/ExpiresAt
values did not move on reads. Concurrent logout deleted only the second
session, its reused cookie/bearer failed, and the original remained authorized.
Identity lockout temporarily denied the original on both surfaces. After
recovery, expired/revoked tokens remained rejected and total session count
matched the pre-outage value. The live row contained its hash and no plaintext
token. Twenty-seven static artifacts plus HTTP HTML/RSC were scanned against
gateway, fixture credentials and all temporary tokens.

No application authentication defect was confirmed by the executed scenarios.
The only failed initial attempt was the rehearsal timeout described above.
No session architecture or application authorization policy was changed.

Final application logout revoked the remaining session and the verified
temporary user was removed. Guarded cleanup removed PostgreSQL, its dedicated
volume/network, all application peers, certificates and source/build context.
The API image created for this run was removed after immutable-ID and attachment
checks. Ports 55432/55443/55444 were released. All development public-table
fingerprints, three healthy container IDs/states and six unrelated worktree
file hashes matched the initial baseline.

Changed files are guard.mjs, https-auth.mjs, https-rehearsal.mjs,
https-rehearsal.test.mjs, the new https-lifecycle.mjs, rehearsal README and
this report. Phase 6C-05B-2 is complete. Phase 6C-06 requires owner approval.
