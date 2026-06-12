# M37 Evidence Pack Audit

Status: draft

## Goal

Audit a local evidence folder for obvious missing files and failed captured steps before using it for M18/M20 review.

This audit is read-only. It does not prove the Telegram MVP is complete; it only catches common evidence gaps.

## Command

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath "evidence\mvp-YYYYMMDD-HHMMSS"
```

Require send evidence:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath "evidence\mvp-YYYYMMDD-HHMMSS" -RequireSend
```

Require Telegram screenshots or logs before M42 review:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath "evidence\mvp-YYYYMMDD-HHMMSS" -RequireSend -RequireTelegramSmoke -RequireDataNotice -RequireStopDrill
```

Final pre-M20 audit after M42 and M20 decision are filled:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath "evidence\mvp-YYYYMMDD-HHMMSS" -RequireSend -RequireTelegramSmoke -RequirePilotDecision -RequireDataNotice -RequireDecisionMatrix -RequireStopDrill
```

JSON output:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath "evidence\mvp-YYYYMMDD-HHMMSS" -Json
```

## What It Checks

Always checks:

- commit/status/diff metadata
- README and checklist presence
- runtime command files `01` through `07`
- `runtime-capture-manifest.json`
- dry-run manifest status
- failed captured command exit codes
- `"ok": true` in `05-preflight.txt`
- unchecked checklist items as warnings by default

With `-RequireSend`:

- `11-plan-once.txt`
- `12-sender-state-before-send.txt`
- `13-send-once.txt`

With `-RequireExposureOnce`:

- `38-exposure-once.txt`

With `-RequireTelegramSmoke`:

- `09-telegram-command-smoke.*`
- `10-telegram-settings-remove-pause.*`

With `-RequirePilotDecision`:

- a local decision or go/no-go note

With `-RequireDataNotice`:

- `DATA-NOTICE.md` or another data notice evidence file

With `-RequireDecisionMatrix`:

- `M42-OPERATOR-MATRIX.md` or another operator matrix file

With `-RequireStopDrill`:

- `STOP-DRILL.md` or another stop drill file

With `-RequireSenderRecoveryNote`:

- `SENDER-RECOVERY-NOTE.md` or another sender recovery note file

With `-RequireDailyPilotLog`:

- `M46-DAILY-PILOT-LOG.md` or another daily pilot log file

With `-RequireFinalMetrics`:

- `M46-FINAL-METRICS.md` or another final pilot metrics file

With `-Strict`, unchecked checklist items become failures.

With `-AllowSkipInstall`, a missing `01-npm-install.txt` is reported as a warning instead of a required failure.

With `-WarnOnly`, the audit prints failures without returning a failing exit code.

## Boundaries

The audit does not:

- inspect screenshots
- verify Telegram contents
- connect to PostgreSQL
- rerun runtime commands
- decide pilot go/no-go

Use it before human review, not instead of human review.
