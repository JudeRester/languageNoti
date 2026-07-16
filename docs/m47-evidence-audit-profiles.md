# M47 Evidence Audit Profiles

Status: draft

## Purpose

Reduce operator mistakes when running evidence audits.

`scripts/audit-evidence-pack.sh` still supports individual `--require-*` options. M47 adds named profiles that expand to common switch combinations.

## Profiles

Profile names accept the documented lowercase form and the PascalCase alias shown in parentheses.

List the current profiles from the script:

```bash
./scripts/audit-evidence-pack.sh --list-profiles
```

### `runtime-base` (`RuntimeBase`)

Use the default runtime evidence audit without adding optional requirements.

Equivalent requirements:

- none beyond the default audit checks

Command:

```bash
./scripts/audit-evidence-pack.sh --evidence-path $evidence --profile runtime-base
```

### `pre-m42` (`PreM42`)

Use after runtime/send/Telegram evidence is collected and before M42 review.

Equivalent requirements:

- `--require-send`
- `--require-telegram-smoke`
- `--require-callback-smoke`
- `--require-db-evidence`
- `--require-data-notice`
- `--require-stop-drill`

Command:

```bash
./scripts/audit-evidence-pack.sh --evidence-path $evidence --profile pre-m42
```

### `pre-m20` (`PreM20`)

Use after M42 and M20 decision templates are filled.

Equivalent requirements:

- `--require-send`
- `--require-telegram-smoke`
- `--require-callback-smoke`
- `--require-db-evidence`
- `--require-pilot-decision`
- `--require-data-notice`
- `--require-decision-matrix`
- `--require-stop-drill`

Command:

```bash
./scripts/audit-evidence-pack.sh --evidence-path $evidence --profile pre-m20
```

### `sender-risk` (`SenderRisk`)

Use only when stale `sending`, failed, blocked, rate-limited, network, unknown, or duplicate-send risk appears.

Equivalent requirements:

- `--require-stop-drill`
- `--require-sender-recovery-note`

Command:

```bash
./scripts/audit-evidence-pack.sh --evidence-path $evidence --profile sender-risk
```

### `db-evidence` (`DbEvidence`, `DatabaseEvidence`)

Use when checking M21 PostgreSQL snapshots and duplicate-check output.

Equivalent requirements:

- `--require-db-evidence`

Command:

```bash
./scripts/audit-evidence-pack.sh --evidence-path $evidence --profile db-evidence
```

### `pilot-daily` (`PilotDaily`)

Use during or after the 7-day pilot to check that M46 templates are present.

Equivalent requirements:

- `--require-daily-pilot-log`
- `--require-final-metrics`

Command:

```bash
./scripts/audit-evidence-pack.sh --evidence-path $evidence --profile pilot-daily --warn-only
```

### `post-pilot` (`PilotFinal`)

Use after the 7-day pilot to confirm pilot log and final metrics templates are present.

Equivalent requirements:

- `--require-pilot-decision`
- `--require-daily-pilot-log`
- `--require-final-metrics`
- `--require-pilot-metrics`

Command:

```bash
./scripts/audit-evidence-pack.sh --evidence-path $evidence --profile post-pilot --warn-only
```

### `exposure-callback` (`ExposureCallback`)

Use for an intermediate audit when exposure-once and callback evidence are being gathered.

Equivalent requirements:

- `--require-send`
- `--require-exposure-once`
- `--require-telegram-smoke`
- `--require-callback-smoke`

Command:

```bash
./scripts/audit-evidence-pack.sh --evidence-path $evidence --profile exposure-callback
```

## Notes

- Profiles are additive with explicit switches.
- Use `--list-profiles` when choosing between profile modes.
- Profiles do not inspect screenshots, query PostgreSQL, parse SQL result semantics, or decide go/no-go.
- Profiles with DB evidence requirements only check that the captured M21 DB files exist and are non-empty.
- Profiles do not weaken the default runtime file checks.
- Use explicit `--require-*` options if a run needs a custom combination.
