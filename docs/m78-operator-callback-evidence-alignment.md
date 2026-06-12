# M78 Operator Callback Evidence Alignment

Status: draft

## Purpose

Make M77 callback smoke evidence visible in the human go/no-go path, not only in the automated evidence audit.

M77 made `scripts/audit-evidence-pack.ps1` require callback smoke files for `pre-m42`, `pre-m20`, and `exposure-callback` profiles. M78 aligns the operator-facing M42 and M20 templates with that requirement so the pilot decision cannot skip the callback evidence review by accident.

## Changes

- `pre-m42` and `pre-m20` audit profiles now require `38-exposure-once.txt` in addition to callback smoke files.
- Wildcard evidence checks now reject empty files.
- M42 source guidance requires:
  - `38-exposure-once.txt`
  - `39-exposure-callback-smoke.*`
  - `40-review-callback-smoke.*`
  - `exposure-callback` audit output with no required failures
- M42 callback review now names the behaviors to inspect:
  - read/opened
  - review CTA
  - answer
  - duplicate/stale
  - wrong-user
- M20 gate guidance and generated `M20-DECISION.md` require the same callback evidence before a `go` decision.
- Static contract audit now checks the source docs, generated templates, audit profiles, and empty-file guard.

## Boundary

This is still a static and operator-evidence alignment milestone.

It does not prove:

- Node/npm runtime availability
- Prisma migration success
- Telegram delivery
- callback behavior in a real sandbox
- M42 completion
- M20 approval

MVP remains no-go until the real runtime evidence, Telegram smoke evidence, M42 matrix, M20 decision, and 7-day pilot evidence exist.
