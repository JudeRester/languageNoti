# M64 Implementation Log

Status: draft

## Goal

Make each evidence folder include a human-readable runtime blocker handoff card.

## Changes

- `scripts/new-evidence-run.ps1` now generates `RUNTIME-BLOCKERS.md` from `00-runtime-evidence-precheck.json`.
- The card records precheck status, required failures, warnings, and `Next:` actions.
- `scripts/audit-evidence-pack.ps1` checks the card as optional handoff context.
- Added `docs/m64-runtime-blocker-card.md`.

## Verification

- PowerShell parser checks pass.
- New evidence folders include `RUNTIME-BLOCKERS.md`.
- The card shows current required runtime blockers and action hints.
- Evidence audit reports the card as present while required runtime files remain failing.

## Boundary

M64 does not make runtime evidence pass and does not replace runtime, Telegram, M20, or pilot evidence.
