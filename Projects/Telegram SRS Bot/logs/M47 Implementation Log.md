# M47 Implementation Log

Status: implemented

## 2026-06-12

Added named evidence audit profiles.

## Completed Work

- Added `-Profile` support to `scripts/audit-evidence-pack.ps1`.
- Added profiles:
  - `runtime-base`
  - `pre-m42`
  - `pre-m20`
  - `sender-risk`
  - `pilot-daily`
  - `post-pilot`
  - `exposure-callback`
- Added `docs/m47-evidence-audit-profiles.md`.
- Updated README, Next Runtime Steps, M37 audit docs, and generated evidence README references.

## Decision

Keep all existing `-Require*` switches for backward compatibility.

Use profiles as shorthand for common operator flows so long command lines are less error-prone.

## Verification

Local ignored evidence folders can verify profile expansion without Node.js/npm.

Runtime evidence remains pending until a real Telegram sandbox and database are available.
