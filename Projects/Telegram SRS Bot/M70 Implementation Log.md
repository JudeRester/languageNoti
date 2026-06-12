# M70 Implementation Log

## Goal

Make failed evidence audits more actionable for the operator without changing MVP pass criteria.

## Changes

- Added required-failure next-action mapping to `scripts/audit-evidence-pack.ps1`.
- Added `nextActions` to JSON audit output.
- Added a text `Next actions for required failures` section when the audit has required failures.
- Added `docs/m70-audit-next-actions.md`.
- Updated gate, readiness, milestone, and static audit docs through M70.

## Verification

- PowerShell parser check for changed scripts.
- Static contract audit.
- Generated evidence-folder audit showing required failures and next actions.
- JSON audit output includes `nextActions`.

## Boundary

M70 is operator guidance only.

It does not replace runtime capture, Prisma validation, migration execution, build, tests, Telegram smoke, M42 review, M20 approval, or pilot evidence.

Optional warning checks remain optional context.
