# M79 Runtime Blocker Refresh And Source Summary

Status: draft

## Purpose

Make generated `RUNTIME-BLOCKERS.md` cards refreshable and easier to act on before runtime evidence capture.

Before M79, the card listed required failures from `00-runtime-evidence-precheck.json`, but it was only a creation-time snapshot. After fixing Node, npm, Docker, `.env`, or static contract blockers, the operator had no single command to refresh the evidence folder and regenerate the card.

M79 adds a refresh command and a source summary so the next fix path is visible at the top of the card.

## Behavior

`scripts/update-runtime-blockers.ps1` reruns `scripts/runtime-evidence-precheck.ps1` against an existing evidence folder and rewrites:

- `00-runtime-evidence-precheck.txt`
- `00-runtime-evidence-precheck.json`
- `00-runtime-evidence-precheck-exit-codes.txt`
- `RUNTIME-BLOCKERS.md`

Use it after each blocker fix:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\update-runtime-blockers.ps1 -EvidencePath $evidence
```

`scripts/new-evidence-run.ps1` and `scripts/update-runtime-blockers.ps1` write a `Blocking Sources` section into `RUNTIME-BLOCKERS.md` with counts for:

- repository/static contract blockers
- local runtime diagnostic blockers
- repository handoff blockers
- static warnings
- diagnostic warnings

The card still lists the individual required failures and warning details with `Next:` actions when available.

The card shows runtime capture as the next valid command only when the refreshed precheck has no required failures. Otherwise it tells the operator to fix required failures and refresh again.

After M80, `scripts/runtime-evidence-precheck.ps1` also treats the refresh script as a required handoff file and includes the refresh command in its text and JSON next-command output.

## Static Guardrail

`scripts/static-contract-audit.ps1` now verifies that:

- the refresh script exists
- the refresh script captures precheck text, JSON, and exit codes
- the refresh script regenerates `RUNTIME-BLOCKERS.md`
- the generated blocker card keeps the blocking-source section and its blocker categories
- `NEXT-RUNTIME-STEPS.md` refreshes blockers before runtime capture

## Boundary

The blocker card is still triage only.

It does not install Node, npm, Docker, PostgreSQL, or a Telegram sandbox bot. It also does not replace M36 runtime capture, M37 evidence audit, M42 operator review, M20 go/no-go, or pilot evidence.
