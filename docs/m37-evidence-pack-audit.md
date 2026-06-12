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

Named profiles:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -ListProfiles
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath "evidence\mvp-YYYYMMDD-HHMMSS" -Profile pre-m42
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath "evidence\mvp-YYYYMMDD-HHMMSS" -Profile pre-m20
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath "evidence\mvp-YYYYMMDD-HHMMSS" -Profile sender-risk
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath "evidence\mvp-YYYYMMDD-HHMMSS" -Profile db-evidence
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath "evidence\mvp-YYYYMMDD-HHMMSS" -Profile exposure-callback
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath "evidence\mvp-YYYYMMDD-HHMMSS" -Profile pilot-daily -WarnOnly
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath "evidence\mvp-YYYYMMDD-HHMMSS" -Profile post-pilot -WarnOnly
```

See [M47 Evidence Audit Profiles](./m47-evidence-audit-profiles.md).
See [M48 Audit Profile Discovery](./m48-audit-profile-discovery.md) for the profile listing command.

## What It Checks

Always checks:

- commit/status/diff metadata
- README and checklist presence
- static contract audit files as optional triage records
- static contract audit JSON summary as optional contract context
- runtime evidence precheck files
- runtime evidence precheck JSON summary
- runtime blocker card status
- runtime command files `01` through `07`
- `runtime-capture-manifest.json`
- manifest `commit` matches `commit.txt`
- manifest `evidencePath` matches the audited evidence folder
- stopped capture failure state from `runtime-capture-manifest.json`
- dry-run manifest status
- dirty worktree status from `runtime-capture-manifest.json`
- failed captured command exit codes
- required manifest step records for required runtime evidence files
- `"ok": true` in `05-preflight.txt`
- unchecked checklist items as warnings by default

With `-Profile pre-m42`:

- passed runtime precheck and blocker-card status
- send evidence
- Telegram smoke evidence
- callback smoke evidence
- DB evidence
- data notice evidence
- stop drill evidence

With `-Profile pre-m20`:

- passed runtime precheck and blocker-card status
- send evidence
- Telegram smoke evidence
- callback smoke evidence
- DB evidence
- pilot decision record
- data notice evidence
- operator decision matrix
- stop drill evidence

With `-Profile db-evidence`:

- M21 DB files `14` through `33`

With `-Profile sender-risk`:

- stop drill evidence
- sender recovery note

With `-Profile pilot-daily`:

- daily pilot log
- final pilot metrics

With `-Profile post-pilot`:

- pilot decision record
- daily pilot log
- final pilot metrics
- M21 pilot metric files `34` through `37`

With `-Profile exposure-callback`:

- passed runtime precheck and blocker-card status
- send evidence
- exposure once evidence
- Telegram smoke evidence
- callback smoke evidence

With the default audit or `-Profile runtime-base`:

- passed runtime precheck and blocker-card status

With `-RequireSend`:

- `11-plan-once.txt`
- `12-sender-state-before-send.txt`
- `13-send-once.txt`
- `includeSend: true` in `runtime-capture-manifest.json`
- passing `plan once`, `sender state before send`, and `send once` steps in `runtime-capture-manifest.json`
- no `sent_unrecorded`, `failed_unrecorded`, or positive `unrecordedCount` in `13-send-once.txt`

With `-RequireExposureOnce`:

- `38-exposure-once.txt`
- `includeExposureOnce: true` in `runtime-capture-manifest.json`
- a passing `exposure once -> 38-exposure-once.txt` step in `runtime-capture-manifest.json`
- no `sent_unrecorded`, `failed_unrecorded`, or positive `unrecordedCount` in `38-exposure-once.txt`

With `-RequireTelegramSmoke`:

- `09-telegram-command-smoke.*`
- `10-telegram-settings-remove-pause.*`

With `-RequireCallbackSmoke`:

- `39-exposure-callback-smoke.*`
- `40-review-callback-smoke.*`

With `-RequireDbEvidence`:

- `14-db-connect.txt`
- `15-users.txt`
- `16-user-settings.txt`
- `17-vocabulary.txt`
- `18-daily-state.txt`
- `19-exposure-batches.txt`
- `20-exposure-batch-items.txt`
- `21-duplicate-batches.txt`
- `22-exposure-events.txt`
- `23-sent-batches.txt`
- `24-duplicate-telegram-message-ids.txt`
- `25-window-violations.txt`
- `26-max-pings-violations.txt`
- `27-opened-events.txt`
- `28-review-sessions.txt`
- `29-review-items.txt`
- `30-review-answers.txt`
- `31-duplicate-review-answers.txt`
- `32-weak-review-answers.txt`
- `33-next-plan-items.txt`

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

With `-RequirePilotMetrics`:

- `34-active-days.txt`
- `35-delivery-reliability.txt`
- `36-review-completion.txt`
- `37-backlog-trend.txt`

With `-Strict`, unchecked checklist items become failures.

With `-AllowSkipInstall`, a missing `01-npm-install.txt` is reported as a warning instead of a required failure.

With `-WarnOnly`, the audit prints failures without returning a failing exit code.

When required failures are present, the text output includes a `Next actions for required failures` section.
JSON output includes the same guidance as `nextActions`.
These actions are operator guidance only and are derived from required `fail` checks, not optional warnings.

## Boundaries

The audit does not:

- inspect screenshots
- verify Telegram contents
- connect to PostgreSQL
- rerun runtime commands
- decide pilot go/no-go

Use it before human review, not instead of human review.
