# M39 Implementation Log

Status: implemented

## 2026-06-12

Added M20 decision and data notice templates to each evidence run.

## Completed Work

- `scripts/new-evidence-run.ps1` now creates:
  - `DATA-NOTICE.md`
  - `M20-DECISION.md`
- `scripts/audit-evidence-pack.ps1` now supports `-RequireDataNotice`.
- M37 audit docs now show the full M20 review command with send, Telegram smoke, pilot decision, and data notice requirements.
- M20 and M38 docs now point operators at the generated templates.

## Decision

Keep these as local evidence templates.

The generated files are intentionally inside ignored `evidence/` folders when used, because they can contain pilot/user details.

## Verification

Template generation and audit discovery can be checked locally without Node.js/npm.

Runtime and Telegram evidence remain pending.
