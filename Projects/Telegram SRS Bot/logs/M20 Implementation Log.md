# M20 Implementation Log

Status: in-progress

## 2026-06-12

Added a pilot readiness gate for the MVP.

## Goal

Make the MVP pilot start condition explicit before running a real 1-user, 7-day Telegram pilot.

## Completed Work

- Added `docs/m20-pilot-readiness-gate.md`.
- Defined go/no-go criteria after the M18 smoke checklist.
- Defined immediate stop conditions for notification pressure, duplicate sends, callback ownership failures, and unexplained `/today` counts.
- Defined daily operator routine and evidence pack.
- Added a short data notice for the pilot user.
- Added soft stop, hard stop, and data cleanup procedures.
- Rewrote `docs/m6-pilot-runbook.md` to remove garbled pilot-user instructions.
- Added launch/stop procedure, manual scheduling boundary, metric sources, and data retention notes.

## Design Notes

- M18 remains the end-to-end technical smoke checklist.
- M20 is the operational decision gate before a real pilot.
- The pilot starts only after build, tests, Prisma generation, migration, and M18 smoke evidence are available in a real runtime.
- Manual `plan:once` and `send:once` remain the safer pilot path until recurring scheduling is explicitly accepted.

## Not Yet Verified

The local workspace still does not expose `node` or `npm`, so runtime gates remain pending:

- `npm install`
- `npm run prisma:generate`
- `npm run prisma:migrate:deploy`
- `npm run build`
- `npm test`

## Next Work

1. Run M18 smoke checklist in a real local runtime.
2. Apply the M20 go/no-go gate before starting the pilot.
3. Collect the M20 evidence pack during the 7-day pilot.
