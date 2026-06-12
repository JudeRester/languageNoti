# M71 DB Evidence Audit

Status: draft

## Purpose

Align M37 evidence audit with the DB evidence required by the MVP gates.

Verification Gates and M21 require PostgreSQL snapshots and duplicate-check output, but before M71 the audit profiles did not directly fail when those files were missing.

## Behavior

`scripts/audit-evidence-pack.ps1` now supports:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath "evidence\mvp-YYYYMMDD-HHMMSS" -RequireDbEvidence
```

The named `db-evidence` profile enables the same checks:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath "evidence\mvp-YYYYMMDD-HHMMSS" -Profile db-evidence
```

The `pre-m42` and `pre-m20` profiles also require DB evidence now, because M42 and M20 review depend on reconciled PostgreSQL snapshots.

## Required Files

`-RequireDbEvidence` checks M21 files `14` through `33`:

- DB connection
- users, settings, vocabulary, daily state
- exposure batches, batch items, events, sent batches
- duplicate batch and duplicate Telegram message-id checks
- allowed-window and max-pings violation checks
- opened events
- review sessions, review items, review answers
- duplicate review answer check
- weak review answers and next plan items

M21 pilot metric files `34` through `37` remain post-pilot metric inputs and are not part of this pre-M20 DB evidence switch.

## Boundary

M71 checks file presence and non-empty output only.

It does not parse SQL result semantics, connect to PostgreSQL, prove rows are correct, inspect screenshots, or approve M20.

The operator still has to review the SQL contents against M18, M20, M21, and M42.

DB snapshots may contain Telegram ids, message ids, or pilot data. Keep evidence folders local, redact before sharing, and do not commit `evidence/`.
