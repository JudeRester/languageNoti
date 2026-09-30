# M45 Implementation Log

Status: implemented

## 2026-06-12

Added a sender recovery note for manual review of send-risk states.

## Completed Work

- Added `docs/m45-sender-recovery-note.md`.
- Updated `scripts/new-evidence-run.ps1` to generate `SENDER-RECOVERY-NOTE.md`.
- Added `-RequireSenderRecoveryNote` to `scripts/audit-evidence-pack.ps1`.
- Linked the sender recovery note from M33, M44, M42, M38, M20, and runtime steps.

## Decision

Use `SENDER-RECOVERY-NOTE.md` rather than a filename containing `DECISION`.

The audit already treats `*decision*.md` as satisfying pilot-decision evidence, so using `DECISION` in this filename could accidentally satisfy `-RequirePilotDecision` without a real `M20-DECISION.md`.

Do not require the recovery note for clean evidence runs. Require it only when stale `sending`, failed, blocked, rate-limited, network, unknown, or duplicate-send risk appears.

## Verification

Local evidence template generation can verify `SENDER-RECOVERY-NOTE.md` without Node.js/npm.

Runtime sender recovery evidence remains pending until a real Telegram sandbox and database are available.
