# Phase 6C-01A rehearsal resource manifest

| Resource | Expected identity |
| --- | --- |
| Compose project | portfolio-6c-rehearsal |
| PostgreSQL container | portfolio-6c-rehearsal-postgres |
| Database and role | portfolio_6c_disposable / rehearsal_user |
| Named volume | portfolio-6c-rehearsal-data |
| Dedicated bridge network | portfolio-6c-rehearsal-network |
| PostgreSQL host binding | 127.0.0.1:55432 → 5432/tcp |

Resources carry the Compose project label, their Compose logical resource label,
portfolio.rehearsal=phase-6c-01a, portfolio.disposable=true and a random
portfolio.rehearsal.instance label created for that startup.

From the repository root on Windows with local Docker Desktop and the
postgres:17-bookworm image already present, run these in order.

    node deploy/rehearsal/guard.mjs preflight
    node deploy/rehearsal/guard.mjs start
    node deploy/rehearsal/guard.mjs verify
    node deploy/rehearsal/guard.mjs cleanup
    node deploy/rehearsal/guard.mjs preflight

If Docker is missing from PATH, set REHEARSAL_DOCKER to the local Docker
executable. The guard pins commands to a local Windows Docker pipe.
The passive port check opens no listener. Docker enforces the binding
when it starts the container.

Startup checks the rendered Compose configuration and requires unused resource
names, an empty rehearsal project and an available port. It uses a generated
rehearsal password and a generated instance label. Compose loads no development
environment file and uses the existing local image. Startup checks the newly
created resources before starting PostgreSQL. Once PostgreSQL is ready, startup
checks that the database is fresh and writes a database comment containing the
instance label and the PostgreSQL cluster identifier. Existing resources prevent
startup. The guard has no command to mark an existing database.

Verification inspects Docker labels, IDs, mounts, network and port bindings
and checks that no other container uses the volume. It queries PostgreSQL over
an explicit Unix socket inside the verified container and compares the database,
role, instance marker and cluster ID. Subsequent tools need to bind their own
operations to that verified target. These commands do not run migrations or
create application administrators.

Cleanup performs the same live verification, then removes the verified container
and network by ID. Docker named volumes have no immutable ID, so cleanup
rechecks the volume creation time, instance label and attachments before removing
the exact volume name. The guard serializes its own start and cleanup commands.
Run them without concurrent manual Docker changes. If the marker is missing or
startup or cleanup is interrupted, commands may refuse to proceed and leave
resources for inspection. Keep them in place until their ownership is established.
A leftover rehearsal.tmp lock after a process crash requires checking that no
guard process is active before removing the lock. Avoid Compose down, prune, or
manual deletion based on resource names.
