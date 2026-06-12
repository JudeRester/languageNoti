# M42 Pre-M20 Operator Decision Matrix

Status: draft

## Purpose

Use this after M37 evidence audit passes and before finalizing the M20 go/no-go decision.

This page does not replace M18, M20, M21, or M37. It converts collected evidence into an operator decision and makes accepted risk explicit.

## Inputs

Fill these before reviewing:

- Evidence folder path:
- Commit hash:
- Runtime machine:
- Database target:
- Telegram sandbox bot:
- Pilot user:
- Operator:
- Review date/timezone:

Required inputs:

- M37 audit output with no required failures
- M18 smoke evidence
- Telegram smoke screenshots or redacted logs
- `DATA-NOTICE.md`
- draft or completed `M20-DECISION.md`
- sender state diagnostic output
- SQL snapshots for users, settings, vocabulary, batches, events, reviews, and daily state

## Immediate No-Go

Mark M20 as `no-go` if any item is true:

- M37 has required failures.
- `npm run preflight` did not report `"ok": true`.
- Build, tests, Prisma validation, generation, or migration failed.
- Evidence was not collected from the intended commit, database, or sandbox bot.
- The pilot user has not received the data notice.
- Telegram send succeeded but DB send status or message id was not recorded.
- Duplicate send risk is unexplained.
- Duplicate callback or duplicate review answer risk is unexplained.
- `/pause` does not prevent later sends.
- `/today` cannot be reconciled with DB rows.
- Operator cannot stop sends and pause the user within 10 minutes.
- Recurring scheduling is required for the pilot.

## Decision Matrix

| Area | Evidence to inspect | Pass | Caution | No-go |
| --- | --- | --- | --- | --- |
| Runtime | files `01`-`07`, manifest, preflight | all pass, correct target | warnings only, explained | missing, failed, or wrong target |
| Telegram commands | smoke screenshots or logs | all MVP commands exercised | minor UX issue, no data risk | command failure or missing pause/resume |
| Planning | `11-plan-once.txt`, SQL snapshots | correct date, window, and limits | settings snapshot limitation noted | wrong date/window or duplicate batches |
| Sending | sender diagnostic, `13-send-once.txt`, DB rows | one send per batch, status recorded | transient Telegram error explained | duplicate, untracked, or out-of-window send |
| Callbacks | exposure/review evidence, SQL rows | opened/review rows reconcile | stale duplicate handled but noted | wrong-user or duplicate answer risk |
| Daily state | `/today`, `daily_learning_states` | counts reconcile | minor display ambiguity | unexplained counters |
| Consent | `DATA-NOTICE.md`, user confirmation | notice sent before first real send | wording improvement needed | notice missing or unclear |
| Operator control | stop procedure, pause proof | stop within 10 minutes | manual-only but documented | no reliable stop path |

## Risk Rating

Choose one:

- Green: all pass; no caution items affect pilot safety.
- Yellow: only documented caution items remain; pilot may proceed manually with added monitoring.
- Red: any immediate no-go or unresolved safety/data risk.

## Required Operator Notes

- Top reason to go or no-go:
- Known limitations accepted for pilot:
- Manual monitoring required during pilot:
- Stop trigger most likely to occur:
- Evidence gaps intentionally accepted:
- Evidence gaps not accepted:

## Final Recommendation

Decision to carry into M20:

- go
- no-go

Reason:

Required follow-up before M6 pilot runbook:
