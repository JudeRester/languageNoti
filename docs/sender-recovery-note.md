# M45 Sender Recovery Note

원 작업 ID: M45

Status: draft

## Purpose

Record the operator decision after a sender risk is found.

This is not an automatic recovery procedure. It is a written review record for stale `sending`, failed, blocked, rate-limited, network, or unknown sender states.

## When To Use

Use this only if M34, M37, M42, M44, or runtime evidence shows a sender risk such as:

- stale `sending` batch
- recent `failed` batch that might need review
- blocked user
- rate-limited Telegram response
- network or unknown send failure
- suspected duplicate send
- Telegram delivery evidence that does not match DB state

## Required Order

1. Stop first with M44 if a send risk is active.
2. Preserve evidence.
3. Capture M34 sender diagnostics.
4. Inspect `exposure_batches`, `exposure_events`, and Telegram evidence.
5. Fill `SENDER-RECOVERY-NOTE.md`.
6. Only then decide whether to keep stopped, mark failed, manually correct DB state, or reschedule.

## Required Checks

- [ ] `STOP-DRILL.md` completed first if send risk is active.
- [ ] M34 sender diagnostics captured.
- [ ] `exposure_batches` row inspected.
- [ ] `exposure_events` rows inspected if any delivery may have happened.
- [ ] Telegram screenshot or redacted log checked.
- [ ] Duplicate-send risk reviewed.
- [ ] M33 policy reviewed.

## Decision Options

Choose one:

- no action; keep evidence only
- keep stopped and mark M20 no-go
- mark batch failed manually after DB backup/evidence
- manually correct DB to sent after delivery is proven
- reschedule only after confirming no Telegram delivery happened
- preserve and mark a prior-local-date attempt-0 batch `skipped` after backup when message id, sent timestamp, and exposure events are all absent
- defer to code change before any further send

Do not choose a resend path if Telegram delivery is uncertain.

## Evidence Record

- Batch id:
- User id:
- Learning date:
- Current DB status:
- Failure type:
- Detected at:
- Detected by:
- Evidence files:
- Telegram delivery confirmed: yes / no / unknown
- Duplicate-send risk: low / medium / high
- Decision:
- Reason:
- Operator:
- Time:
- Follow-up:

## M20 Impact

Mark M20 as `no-go` if:

- delivery evidence and DB state conflict cannot be reconciled
- duplicate-send risk remains medium or high
- operator cannot inspect the affected DB rows
- recovery would require guessing whether Telegram delivery happened
- another send is needed before the recovery decision is written
