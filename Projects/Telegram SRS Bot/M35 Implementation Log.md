# M35 Implementation Log

Status: implemented

## 2026-06-12

Improved the M34 sender state diagnostic so it can use the local Docker Compose PostgreSQL service when host `psql` is unavailable.

## Completed Work

- Added `-UseDockerCompose` to `scripts/check-sender-state.ps1`.
- Added Docker mode options:
  - `-DockerComposeService`
  - `-DockerDatabase`
  - `-DockerUser`
- Docker mode pipes the generated SQL report into `docker compose exec -T postgres psql -U postgres -d language_noti -f -`.
- Host mode still uses `DATABASE_URL` with local `psql`.
- Updated M21, M23, M33, and M34 docs with Docker fallback usage.

## Decision

Keep both execution modes:

- Host `psql` mode for environments with PostgreSQL client tools installed.
- Docker Compose mode for the M23 local runtime path.

Both modes are read-only and do not recover, reschedule, or mutate sender state.

## Verification

Local failure behavior was checked:

- Host mode fails when `psql` is missing.
- Docker mode is expected to fail in this workspace because Docker is not on PATH.

Full DB output remains pending until the runtime environment provides Docker/PostgreSQL or host `psql`.
