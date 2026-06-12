# M84 Manual Command Manifest Alignment

Status: draft

## Goal

Prevent manual command output files from being mistaken for profile-passing M37 evidence after M82 made runtime capture manifest records gate-relevant.

## Change

Manual `npm run plan:once`, `npm run send:once`, and `npm run exposure:once` commands are now documented as diagnostic helpers only.

Callback/pre-M42 capture commands now include both `-IncludeSend` and `-IncludeExposureOnce` in one run.

For audit profiles that require send or exposure-once evidence, operators must use `scripts/capture-runtime-evidence.ps1` so `runtime-capture-manifest.json` records:

- `includeSend: true` and passing send step records when send evidence is required
- `includeExposureOnce: true` and a passing `exposure once -> 38-exposure-once.txt` step when exposure-once evidence is required

For profiles that require both, such as `exposure-callback`, `pre-m42`, and `pre-m20`, use one combined capture:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\capture-runtime-evidence.ps1 -EvidencePath $evidence -IncludeSend -IncludeExposureOnce -FailOnSenderRisk -Redact
```

## Why

Manual `Tee-Object` output can create files such as `13-send-once.txt` or `38-exposure-once.txt`, but it does not update `runtime-capture-manifest.json`. Treating those files as equivalent to captured evidence would bypass the M82 manifest guard.

Separate manifest-backed captures can also be misleading for combined profiles: the later capture rewrites `runtime-capture-manifest.json`, so an exposure-only capture after send capture can erase the manifest proof for `includeSend` and send step records.

## Verification

Use the static contract audit:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\static-contract-audit.ps1
```

Use M37 profile audits to confirm manual-only evidence fails until manifest-backed capture is present:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath $evidence -Profile exposure-callback
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath $evidence -Profile pre-m42
```
