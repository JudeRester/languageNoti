# M47 Evidence Audit Profiles

Status: draft

## Purpose

Reduce operator mistakes when running evidence audits.

`scripts/audit-evidence-pack.ps1` still supports individual `-Require*` switches. M47 adds named profiles that expand to common switch combinations.

## Profiles

Profile names accept the documented lowercase form and the PascalCase alias shown in parentheses.

List the current profiles from the script:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -ListProfiles
```

### `runtime-base` (`RuntimeBase`)

Use the default runtime evidence audit without adding optional requirements.

Equivalent requirements:

- none beyond the default audit checks

Command:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath $evidence -Profile runtime-base
```

### `pre-m42` (`PreM42`)

Use after runtime/send/Telegram evidence is collected and before M42 review.

Equivalent requirements:

- `-RequireSend`
- `-RequireTelegramSmoke`
- `-RequireCallbackSmoke`
- `-RequireDbEvidence`
- `-RequireDataNotice`
- `-RequireStopDrill`

Command:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath $evidence -Profile pre-m42
```

### `pre-m20` (`PreM20`)

Use after M42 and M20 decision templates are filled.

Equivalent requirements:

- `-RequireSend`
- `-RequireTelegramSmoke`
- `-RequireCallbackSmoke`
- `-RequireDbEvidence`
- `-RequirePilotDecision`
- `-RequireDataNotice`
- `-RequireDecisionMatrix`
- `-RequireStopDrill`

Command:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath $evidence -Profile pre-m20
```

### `sender-risk` (`SenderRisk`)

Use only when stale `sending`, failed, blocked, rate-limited, network, unknown, or duplicate-send risk appears.

Equivalent requirements:

- `-RequireStopDrill`
- `-RequireSenderRecoveryNote`

Command:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath $evidence -Profile sender-risk
```

### `db-evidence` (`DbEvidence`, `DatabaseEvidence`)

Use when checking M21 PostgreSQL snapshots and duplicate-check output.

Equivalent requirements:

- `-RequireDbEvidence`

Command:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath $evidence -Profile db-evidence
```

### `pilot-daily` (`PilotDaily`)

Use during or after the 7-day pilot to check that M46 templates are present.

Equivalent requirements:

- `-RequireDailyPilotLog`
- `-RequireFinalMetrics`

Command:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath $evidence -Profile pilot-daily -WarnOnly
```

### `post-pilot` (`PilotFinal`)

Use after the 7-day pilot to confirm pilot log and final metrics templates are present.

Equivalent requirements:

- `-RequirePilotDecision`
- `-RequireDailyPilotLog`
- `-RequireFinalMetrics`
- `-RequirePilotMetrics`

Command:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath $evidence -Profile post-pilot -WarnOnly
```

### `exposure-callback` (`ExposureCallback`)

Use for an intermediate audit when exposure-once and callback evidence are being gathered.

Equivalent requirements:

- `-RequireSend`
- `-RequireExposureOnce`
- `-RequireTelegramSmoke`
- `-RequireCallbackSmoke`

Command:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath $evidence -Profile exposure-callback
```

## Notes

- Profiles are additive with explicit switches.
- Use `-ListProfiles` when choosing between profile modes.
- Profiles do not inspect screenshots, query PostgreSQL, parse SQL result semantics, or decide go/no-go.
- Profiles with DB evidence requirements only check that the captured M21 DB files exist and are non-empty.
- Profiles do not weaken the default runtime file checks.
- Use explicit `-Require*` switches if a run needs a custom combination.
