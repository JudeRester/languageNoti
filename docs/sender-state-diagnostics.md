# M34 Sender State Diagnostics

원 작업 ID: M34

Status: current — Linux/Bash

## Goal

Provide a read-only PostgreSQL safety check before `send:once`, failed-send recovery, or scheduler readiness review.

## Commands

```bash
source ./scripts/load-env.sh .env
./scripts/check-sender-state.sh
```

Write a report and fail when core risk rows are present:

```bash
./scripts/check-sender-state.sh \
  --output "$evidence/12-sender-state-before-send.txt" \
  --fail-on-risk
```

Options:

- `--env PATH`: load `DATABASE_URL` from another env file
- `--database-url URL`: explicitly select the database
- `--output PATH`: write the report
- `--stale-minutes N`: stale `sending` threshold
- `--recent-hours N`: recent failed-batch window
- `--fail-on-risk`: exit 2 when counted risks are found

The script always uses host `psql` and `DATABASE_URL`. Docker is neither required nor a special execution mode. A Compose database is accessed through its published connection URL exactly like any other PostgreSQL database.

## Checks

- database identity
- stale `sending` batches
- recent failed and due scheduled batches
- open `scheduled` or `sending` batches whose learning date is older than the user's current local date
- duplicate Telegram message IDs and idempotency keys
- item-count mismatches and sequence gaps
- max-pings and allowed-window violations
- sent-batch policy snapshot gaps for legacy rows
- paused/blocked users with due batches
- repeated attempts and blocked/rate-limited errors

## Safety Boundary

The script is read-only. It does not reset locks, reschedule batches, mutate send state, call Telegram, or prove runtime readiness by itself.

Mutable current settings are authoritative for `scheduled` and `sending` rows. Prior-user-local-date open rows are counted as risk even though the sender's claim guard cannot deliver them; they require an explicit preserved disposition before pilot operation. New `sent` rows are audited against the policy snapshot stored when they were planned. Legacy sent rows without a snapshot are listed for operator review but are not compared against current settings, because changing settings later must not rewrite historical policy.

If it reports risk, preserve the report and follow M33/M45 before retrying.
