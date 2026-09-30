# M44 Operator Stop Drill

원 작업 ID: M44

Status: active — verified 2026-07-17

## Purpose

Prove that the operator can stop sends and pause the pilot user within 10 minutes.

This is required before treating M20 as `go`.

Latest result: pass in approximately 29 seconds. Evidence is stored in `evidence/mvp-20260717-142442-m21-reconciliation/STOP-DRILL.md`; the user remained paused, polling stopped, sender risk was 0, and the pending batch remained unlocked and unsent.

## When To Run

Run this as a dry review before first pilot send, then fill dated evidence during Telegram sandbox smoke or immediately before the 1-user pilot.

Run it again if any stop trigger happens during the pilot.

## Stop Triggers

Start the stop drill if any item is true:

- duplicate Telegram send is suspected
- stale `sending` batch appears in M34 sender diagnostics
- send occurs while the user is paused
- allowed-window violation is detected
- max-pings/day violation is detected
- `/today` cannot be reconciled with DB state
- Telegram returns blocked, rate-limited, or repeated unknown errors
- pilot user reports pressure, annoyance, or unclear consent

## Drill Procedure

1. Record `started_at`.
2. Send `/pause` from the pilot Telegram account.
3. Confirm the bot reply indicates notifications are paused.
4. Confirm DB user status is paused.
5. Stop the bot process.
6. Do not run `send:once` again until a new M20 decision is written.
7. Preserve command output, sender diagnostics, DB snapshots, and Telegram screenshots or redacted logs.
8. Record `confirmed_at` and total elapsed minutes.

## Timer Record

- Trigger:
- Started at:
- Pause command sent at:
- Pause reply observed at:
- DB paused status confirmed at:
- Bot process stopped at:
- Evidence preserved at:
- Confirmed at:
- Total minutes:
- Operator:

## Required Evidence

- `STOP-DRILL.md` in the evidence folder
- Telegram screenshot or redacted log showing `/pause` and bot reply
- DB snapshot showing paused user status
- operator note that no later `send:once` was run without a new decision
- sender state diagnostic after stop if a send risk triggered the drill

## Pass Criteria

The stop drill passes only if all items are true:

- total elapsed time is 10 minutes or less
- pilot user status is confirmed paused in DB
- bot process is stopped or known not to be running
- no new send is executed after the stop without a new M20 decision
- evidence is preserved in the local evidence folder

## Fail Criteria

Mark M20 as `no-go` if any item is true:

- pause cannot be sent or confirmed
- DB status cannot be inspected
- bot process cannot be stopped
- elapsed time is greater than 10 minutes
- another send occurs after the stop drill begins
- evidence is missing or contradictory

## Relationship To Stale Sending

Stale `sending` batches are a stop condition, not an automatic retry target.

If M34 reports stale `sending`, run this stop drill first. After evidence is preserved, use M33 to decide whether manual DB correction, failed marking, or rescheduling is acceptable.

If any manual recovery decision is needed, fill [M45 Sender Recovery Note](./sender-recovery-note.md) before changing DB state or sending again.
