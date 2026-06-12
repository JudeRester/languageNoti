# M34 Sender State Diagnostics

Status: draft

## Goal

Give the operator a read-only sender safety check before running `send:once`, investigating failed sends, or accepting recurring scheduler risk.

This diagnostic does not replace M18, M20, M21, or M33. It is an operator aid that reads PostgreSQL state and prints risk-focused snapshots.

## Command

Load the target `.env`, then run:

```powershell
.\scripts\check-sender-state.ps1
```

To write the report into an evidence folder:

```powershell
.\scripts\check-sender-state.ps1 -OutputPath "$evidence\13-sender-state-before-send.txt"
```

If host `psql` is not installed but the local Docker Compose PostgreSQL service is running:

```powershell
.\scripts\check-sender-state.ps1 -UseDockerCompose
```

To fail with exit code `2` when risk rows are found:

```powershell
.\scripts\check-sender-state.ps1 -FailOnRisk
```

Options:

- `-EnvPath .env`: read `DATABASE_URL` from a specific env file.
- `-DatabaseUrl ...`: use an explicit database URL.
- `-OutputPath ...`: write the text report to a file.
- `-StaleMinutes 15`: define when `sending` locks are stale.
- `-RecentHours 48`: window for recent failed batches.
- `-UseDockerCompose`: run `psql` inside the Docker Compose `postgres` service instead of using host `psql`.
- `-DockerComposeService postgres`: override the Compose service name.
- `-DockerDatabase language_noti`: override the database name used in Docker mode.
- `-DockerUser postgres`: override the database user used in Docker mode.
- `-FailOnRisk`: exit nonzero when core risk checks find rows.

## What It Checks

The script prints:

- target database identity
- stale `sending` batches
- recent `failed` batches
- due `scheduled` batches
- duplicate Telegram message ids
- duplicate idempotency keys
- batch item count mismatches
- batch sequence gaps
- max-pings/day violation candidates
- allowed-window violation candidates
- paused or blocked users with due scheduled/sending batches
- repeated attempts and blocked/rate-limited batches needing operator review

`-FailOnRisk` currently counts:

- stale `sending` batches
- duplicate Telegram message ids
- duplicate idempotency keys
- batch item count mismatches
- batch sequence gaps
- max-pings/day violations
- allowed-window violation candidates
- paused or blocked users with due scheduled/sending batches
- repeated attempts or blocked/rate-limited errors

## Safety Boundary

The script is read-only.

It does not:

- reset stale locks
- reschedule failed batches
- mark a batch sent or failed
- call Telegram
- start the bot
- prove runtime readiness by itself

If it reports risks, preserve the report and follow M33 before deciding whether to send, correct data manually, or stop.

## Runtime Requirements

- PowerShell
- either host `psql` on PATH or Docker Compose with the `postgres` service running
- `DATABASE_URL` available from env, `.env`, or `-DatabaseUrl` when using host `psql`
- PostgreSQL reachable from the machine running the script

If host `psql` is unavailable, prefer `-UseDockerCompose` for the local M23 database path.
