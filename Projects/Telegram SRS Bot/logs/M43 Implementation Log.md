# M43 Implementation Log

Status: implemented

## 2026-06-12

Added evidence-folder support for the M42 operator matrix.

## Completed Work

- Updated `scripts/new-evidence-run.ps1` to generate `M42-OPERATOR-MATRIX.md`.
- Updated generated evidence README flow to include M37, M42, and M20 explicitly.
- Updated generated `M20-DECISION.md` required checks to include the completed M42 operator matrix.
- Added `-RequireDecisionMatrix` to `scripts/audit-evidence-pack.ps1`.
- Updated runtime and audit docs with a two-pass audit flow: first before M42, then final pre-M20 with the M42 matrix and M20 decision required.

## Decision

Use `M42-OPERATOR-MATRIX.md` as the generated evidence filename.

Avoid `M42-DECISION-MATRIX.md` because existing pilot-decision wildcard checks include `*decision*.md`, which could accidentally satisfy `-RequirePilotDecision` without a real M20 decision record.

Do not require the M42 matrix by default in M37 audit. Require it only when the operator passes `-RequireDecisionMatrix`, preserving the flow where M37 can run before M42 is filled.

## Verification

Local template generation can be verified without Node.js/npm.

Runtime execution remains pending until Node.js, npm, Docker/PostgreSQL, and a Telegram sandbox bot are available.
