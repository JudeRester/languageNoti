# M34 Implementation Log

Status: implemented

## 2026-06-12

Added a read-only sender state diagnostic for operator safety before sending or accepting recurring scheduler risk.

## Completed Work

- Added `scripts/check-sender-state.ps1`.
- Added `docs/m34-sender-state-diagnostics.md`.
- The script reports:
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
  - paused or blocked users with due batches
  - repeated attempts and blocked/rate-limited batches needing operator review
- Added `-OutputPath` for evidence capture.
- Added `-FailOnRisk` for operator gates.
- Added `-UseDockerCompose` so the diagnostic can use the M23 local PostgreSQL service without host `psql`.

## Decision

Keep the diagnostic read-only.

M34 intentionally does not implement automatic stale-lock recovery or failed-batch retry. Those remain M33 follow-up decisions.

## Verification

Local syntax/load behavior was checked in this workspace.

Full DB output remains pending because this workspace does not expose `psql`, Docker/PostgreSQL, Node.js/npm, or a Telegram sandbox bot.

## Follow-up

1. Run the diagnostic in the M23/M21 runtime environment.
2. Capture output before `send:once` during smoke evidence.
3. Use M33 before deciding whether any reported risk can be manually recovered.
