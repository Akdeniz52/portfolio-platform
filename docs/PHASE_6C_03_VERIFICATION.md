# Phase 6C-03 verification

Verified locally on 16 November 2026. The production multi-stage Dockerfile
built with locked restore and Release publish. Docker used the current backend
working tree, which includes the existing uncommitted Mersin seed edit.
The test database used reviewed migrations and synthetic records only.

| Check | Observed result |
| --- | --- |
| Production image | sha256:b0f81504441f683a262983a30ba5a7cfac1f2c28225c1bddb56a7f11e1b9eae8 |
| Image size | 353,525,572 bytes, as reported by Docker |
| Startup | 1,142 ms from Docker StartedAt to first successful liveness poll, including probe overhead |
| Resource snapshot | 0.79% CPU and 63 MiB memory at the health probe |
| Runtime | ASP.NET Core 10, Production, non-root and non-privileged, read-only root with temporary /tmp, no persistent mount |
| Ports | Image exposes 8080/tcp. HTTP passed on 8097 with PORT and on 8080 with PORT absent. Startup logs confirmed 0.0.0.0:8097. |
| Healthy database | HTTP 200 for liveness and uncached readiness, plus localized public profiles read through rehearsal_runtime |
| Real outage and recovery | Paused only verified rehearsal PostgreSQL. Liveness stayed 200 and readiness returned sanitized 503. The same API process became ready and served the profile after unpause. |
| Shutdown and restart | SIGTERM exited with code 0. The same container restarted and became ready. |
| Configuration failures | Invalid PORT, missing connection, missing gateway and invalid CORS origin caused explicit startup failure. Unreachable PostgreSQL and incorrect credentials kept liveness up and readiness down. |
| Privacy and security | Synthetic private email absent from public payloads. Unauthorized admin response was 401 and no-store. CORS, nosniff and production OpenAPI exclusion passed. Container logs, image config and build layer commands were checked for rehearsal secrets. |
| Data integrity | Rehearsal public-table fingerprints matched before and after startup, outage and restart. Migration history, synthetic rows and empty admin/session tables were unchanged. |

The first run exposed that Docker Desktop reports an empty active port map for
a paused container. The verifier stopped before unpause. The resources were
resumed and removed after manually verifying their Docker identities and the
PostgreSQL marker. The fix permits the empty active map only for a known paused
resource and still requires the loopback binding in HostConfig. The subsequent
fresh run passed 33/33 live image assertions and 25/25 database recovery checks,
including the simulated restore identity assertion from 6C-02. The guard,
database recovery and deployment environment tests passed 70/70. No application
source changed in this phase.

Before cleanup the rehearsal Docker and PostgreSQL identities were verified.
All rehearsal containers, network, volume, published ports and the phase image
tag were released. Development container identities and states and all public
table fingerprints matched before and after. All three development services
were healthy and the original PostgreSQL volume remained.

These are single-host measurements on Docker Desktop. Render routing, TLS,
startup, resource limits and managed PostgreSQL behavior remain untested.
The image checks cover known rehearsal secrets, configuration and layer commands.
They are not an exhaustive scan of external base layers. Phase 6C-04 has not started.
