# M82 Exposure Once Manifest Audit

Status: draft

## Goal

Prevent callback-ready evidence packs from passing when required evidence files exist but the runtime capture manifest does not prove the matching capture steps.

## Change

`scripts/audit-evidence-pack.ps1` now checks `runtime-capture-manifest.json` for required captured step records.

When `-RequireExposureOnce` or a profile that enables it is used:

- `38-exposure-once.txt` must exist
- `38-exposure-once.txt` must not contain unrecorded sender outcomes
- `runtime-capture-manifest.json` must record `includeExposureOnce: true`
- `runtime-capture-manifest.json` must include a non-skipped `exposure once -> 38-exposure-once.txt` step with exit code `0`

This mirrors the existing send-evidence manifest flag check for `includeSend`.

The audit also requires manifest step records for the base runtime files `01` through `07`, and for send files `11` through `13` when `-RequireSend` is used.

## Why

Exposure callback smoke review depends on a real `exposure:once` runtime capture before inspecting callback behavior. A copied or manually created `38-exposure-once.txt` should not satisfy the audit unless the manifest also records that the capture command included exposure once and that the exposure-once step completed successfully.

## Verification

Use the static contract audit:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\static-contract-audit.ps1
```

Use M37 with an exposure-required profile or switch:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath $evidence -RequireExposureOnce
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath $evidence -Profile exposure-callback
```

After M83, missing manifest flags also produce targeted `nextActions` that tell the operator which capture option to rerun.
