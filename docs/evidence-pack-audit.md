# M37 Evidence Pack Audit

원 작업 ID: M37

Status: draft

## Goal

Audit a local evidence folder for obvious missing files and failed captured steps before using it for M18/M20 review.

This audit is read-only. It does not prove the Telegram MVP is complete; it only catches common evidence gaps.

## Command

```bash
./scripts/audit-evidence-pack.sh --evidence-path "evidence/mvp-YYYYMMDD-HHMMSS"
```

Require send evidence:

```bash
./scripts/audit-evidence-pack.sh --evidence-path "evidence/mvp-YYYYMMDD-HHMMSS" --require-send
```

Require Telegram screenshots or logs before M42 review:

```bash
./scripts/audit-evidence-pack.sh --evidence-path "evidence/mvp-YYYYMMDD-HHMMSS" --require-send --require-telegram-smoke --require-data-notice --require-stop-drill
```

Final pre-M20 audit after M42 and M20 decision are filled:

```bash
./scripts/audit-evidence-pack.sh --evidence-path "evidence/mvp-YYYYMMDD-HHMMSS" --require-send --require-telegram-smoke --require-pilot-decision --require-data-notice --require-decision-matrix --require-stop-drill
```

JSON output:

```bash
./scripts/audit-evidence-pack.sh --evidence-path "evidence/mvp-YYYYMMDD-HHMMSS" --json
```

Named profiles:

```bash
./scripts/audit-evidence-pack.sh --list-profiles
./scripts/audit-evidence-pack.sh --evidence-path "evidence/mvp-YYYYMMDD-HHMMSS" --profile pre-m42
./scripts/audit-evidence-pack.sh --evidence-path "evidence/mvp-YYYYMMDD-HHMMSS" --profile pre-m20
./scripts/audit-evidence-pack.sh --evidence-path "evidence/mvp-YYYYMMDD-HHMMSS" --profile sender-risk
./scripts/audit-evidence-pack.sh --evidence-path "evidence/mvp-YYYYMMDD-HHMMSS" --profile db-evidence
./scripts/audit-evidence-pack.sh --evidence-path "evidence/mvp-YYYYMMDD-HHMMSS" --profile exposure-callback
./scripts/audit-evidence-pack.sh --evidence-path "evidence/mvp-YYYYMMDD-HHMMSS" --profile pilot-daily --warn-only
./scripts/audit-evidence-pack.sh --evidence-path "evidence/mvp-YYYYMMDD-HHMMSS" --profile post-pilot --warn-only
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

With `--profile pre-m42`:

- passed runtime precheck and blocker-card status
- send evidence
- Telegram smoke evidence
- callback smoke evidence
- DB evidence
- data notice evidence
- stop drill evidence

With `--profile pre-m20`:

- passed runtime precheck and blocker-card status
- send evidence
- Telegram smoke evidence
- callback smoke evidence
- DB evidence
- pilot decision record
- data notice evidence
- operator decision matrix
- stop drill evidence

With `--profile db-evidence`:

- M21 DB files `14` through `33`

With `--profile sender-risk`:

- stop drill evidence
- sender recovery note

With `--profile pilot-daily`:

- daily pilot log
- final pilot metrics

With `--profile post-pilot`:

- pilot decision record
- daily pilot log
- final pilot metrics
- M21 pilot metric files `34` through `37`

With `--profile exposure-callback`:

- passed runtime precheck and blocker-card status
- send evidence
- exposure once evidence
- Telegram smoke evidence
- callback smoke evidence

With the default audit or `--profile runtime-base`:

- passed runtime precheck and blocker-card status

With `--require-send`:

- `11-plan-once.txt`
- `12-sender-state-before-send.txt`
- `13-send-once.txt`
- `includeSend: true` in `runtime-capture-manifest.json`
- passing `plan once`, `sender state before send`, and `send once` steps in `runtime-capture-manifest.json`
- no `sent_unrecorded`, `failed_unrecorded`, or positive `unrecordedCount` in `13-send-once.txt`

With `--require-exposure-once`:

- `38-exposure-once.txt`
- `includeExposureOnce: true` in `runtime-capture-manifest.json`
- a passing `exposure once -> 38-exposure-once.txt` step in `runtime-capture-manifest.json`
- no `sent_unrecorded`, `failed_unrecorded`, or positive `unrecordedCount` in `38-exposure-once.txt`

With `--require-telegram-smoke`:

- `09-telegram-command-smoke.*`
- `10-telegram-settings-remove-pause.*`

With `--require-callback-smoke`:

- `39-exposure-callback-smoke.*`
- `40-review-callback-smoke.*`

With `--require-db-evidence`:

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

With `--require-pilot-decision`:

- a local decision or go/no-go note

With `--require-data-notice`:

- `DATA-NOTICE.md` or another data notice evidence file

With `--require-decision-matrix`:

- `M42-OPERATOR-MATRIX.md` or another operator matrix file

With `--require-stop-drill`:

- `STOP-DRILL.md` or another stop drill file

With `--require-sender-recovery-note`:

- `SENDER-RECOVERY-NOTE.md` or another sender recovery note file

With `--require-daily-pilot-log`:

- `M46-DAILY-PILOT-LOG.md` or another daily pilot log file

With `--require-final-metrics`:

- `M46-FINAL-METRICS.md` or another final pilot metrics file

With `--require-pilot-metrics`:

- `34-active-days.txt`
- `35-delivery-reliability.txt`
- `36-review-completion.txt`
- `37-backlog-trend.txt`

With `--strict`, unchecked checklist items become failures.

With `--allow-skip-install`, a missing `01-npm-install.txt` is reported as a warning instead of a required failure.

With `--warn-only`, the audit prints failures without returning a failing exit code.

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
