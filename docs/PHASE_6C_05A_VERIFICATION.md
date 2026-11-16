# Phase 6C-05A HTTPS authentication and sessions

The rehearsal uses the production Next.js BFF, the ASP.NET Core Identity
administrator provisioner and the PostgreSQL session store behind the 6C-04B
proxy. The API and frontend remain inside the dedicated Docker bridge. The
test client verifies a disposable CA and both HTTPS hostnames. Docker resource
identity and the PostgreSQL marker are checked before provisioning, session
queries and cleanup. Credentials and private SQL travel through stdin.

The production Dockerfile's restore could not reach NuGet with the build
network disabled. The run used a framework-dependent Release publish from the
existing local NuGet cache with `--no-restore -p:UseAppHost=false`. A temporary
offline build packaged it using the production Dockerfile's same .NET 10 runtime
base, non-root user, entrypoint and exclusion of development settings.
Next.js was built from the current worktree in its isolated Linux container.

Reproduction uses `REHEARSAL_PROJECT=portfolio-6c-rehearsal` and the verified
6C-04B prerequisites. From the repository root, run the guard commands
`start`, `https-auth-tests`, `verify`, `cleanup` and `preflight`.
The focused Node suite covers the rehearsal guards, test targets,
database recovery logic, HTTPS runner and deployment environment. It also
checks that the new command rejects missing and development project targets
before invoking Docker.

| Executed checks | Result |
| --- | ---: |
| Automated guard and configuration checks | 92/92 |
| Live disposable PostgreSQL preparation and recovery | 25/25 |
| Live HTTPS transport, proxy, public endpoint and privacy checks | 30/30 |
| Live HTTPS authentication and session checks | 8/8 |
| Live logout and fixture cleanup checks | 2/2 |

Both localized login pages returned 200. Invalid credentials and anonymous
reads returned 401. Direct API login without the gateway returned 403.
Correct credentials returned 200 through the BFF, authenticated dashboard
and session reads succeeded, and the browser-facing response included no raw
token outside the cookie. The cookie was Secure, HttpOnly, SameSite=Strict,
host-only, and scoped to /. The cookie jar withheld it from the API host,
HTTP, cross-site contexts and script reads. The PostgreSQL row matched the
cookie's SHA-256 hash, disposable user, security stamp and eight-hour expiry.
An expired row produced 401 while the cookie jar still held the cookie.
Missing and incorrect CSRF headers returned 403. The same-origin request
successfully invoked the BFF's refresh endpoint.

The privacy checks covered 27 static client artifacts, served JavaScript
and rendered HTML/RSC. The gateway value and temporary account/session
values were included in the scan. Logout through the BFF removed the
persisted session and expired the client cookie. Fixture deletion verified
the exact user and zero remaining sessions. Guarded cleanup removed the
disposable containers, network, volume, certificates, snapshot and the
image created for the run. Ports 55432, 55443 and 55444 were released.
Development database fingerprints, three healthy development container
identities and six pre-existing worktree files matched the baseline.

The first two live runs reached the expiry check successfully, then logout
returned 400. The first request omitted the JSON body. The second supplied it
to Node's HTTPS client without a Content-Length, and DELETE does not enable
automatic chunk framing. The harness now sends the empty JSON body used by the
application client with an explicit Content-Length. Each earlier database was
disposed of through verified cleanup before repeating from a fresh cluster.
The fix is confined to the rehearsal client.

The client uses the existing frontend lockfile's cookie jar. Host, scheme,
SameSite and script-read checks are client evidence. Browser UI and hosted TLS
were not exercised. Cookie expiry is checked against the stored eight-hour
policy and with a controlled expiry of the exact fixture session. This
exercises server enforcement without an eight-hour wait. Broader revocation,
restart scenarios and advanced CSRF coverage remain for 6C-05B.
