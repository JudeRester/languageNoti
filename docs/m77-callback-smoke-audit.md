# M77 Callback Smoke Audit

Status: draft

## Purpose

Make callback smoke evidence a required audit input for pre-M42, pre-M20, and exposure-callback reviews.

Before M77, the `exposure-callback` profile required `38-exposure-once.txt` and Telegram command smoke screenshots, but it did not require any callback-specific screenshot or redacted log files. That could let an evidence pack reach operator review without proving the exposure read, review CTA, and review answer callback path was exercised.

The runbooks now also call out that `38-exposure-once.txt` must be collected before the `exposure-callback` profile is used.

## Behavior

`scripts/audit-evidence-pack.ps1` now supports:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\audit-evidence-pack.ps1 -EvidencePath "evidence\mvp-YYYYMMDD-HHMMSS" -RequireCallbackSmoke
```

The switch requires:

- `39-exposure-callback-smoke.*`
- `40-review-callback-smoke.*`

The named profiles now require callback smoke evidence:

- `pre-m42`
- `pre-m20`
- `exposure-callback`

## Evidence Names

Use these files in the evidence folder:

- `39-exposure-callback-smoke.png` or `.txt` for exposure read/open and review CTA evidence
- `40-review-callback-smoke.png` or `.txt` for review answer, duplicate, stale, or wrong-user evidence

Redacted text logs are acceptable when screenshots are not practical.

Collect `38-exposure-once.txt` with `capture-runtime-evidence.ps1 -IncludeExposureOnce` before running the `exposure-callback` profile. A manual `npm run exposure:once` capture can help diagnose failures, but it does not create the manifest flag or required manifest step records that M82/M37 require for profile-passing evidence.

## Boundary

M77 is an evidence audit guardrail only.

It checks that callback smoke evidence files exist. It does not inspect screenshot contents, prove Telegram delivery, query PostgreSQL, validate callback semantics, replace M18/M20 review, or make the pilot ready.
