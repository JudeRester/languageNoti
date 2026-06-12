# M64 Runtime Blocker Card

Status: draft

## Purpose

Generate and refresh a compact runtime handoff card inside each evidence folder.

M63 made precheck failures actionable with `action` hints. M64 copies the important failures and warnings into `RUNTIME-BLOCKERS.md` so an operator can see the current no-go state without opening JSON.

## Behavior

`scripts/new-evidence-run.ps1` creates `RUNTIME-BLOCKERS.md` when diagnostics are not skipped.

After M79, refresh the same evidence folder after fixing blockers:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\update-runtime-blockers.ps1 -EvidencePath $evidence
```

The default env file is `.env`. If the runtime uses another env file, pass the same `-EnvPath` used for precheck:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\update-runtime-blockers.ps1 -EvidencePath $evidence -EnvPath .env.runtime
```

The refresh command reruns `scripts/runtime-evidence-precheck.ps1`, rewrites:

- `00-runtime-evidence-precheck.txt`
- `00-runtime-evidence-precheck.json`
- `00-runtime-evidence-precheck-exit-codes.txt`
- `RUNTIME-BLOCKERS.md`

The card includes:

- current status
- checked time
- commit
- env path
- precheck `ok`
- precheck exit codes
- required failure count
- warning count
- blocker source summary for static, diagnostic, and repository handoff failures
- required failures with `Next:` actions
- warnings with `Next:` actions
- refresh command
- next valid command, shown as runtime capture only when no required failures remain

After M81, the default audit, `runtime-base`, `pre-m42`, `pre-m20`, and `exposure-callback` profiles require the card and fail unless it says `PRECHECK PASSED - RUNTIME EVIDENCE STILL REQUIRED`. Other sidecar profiles may still report the card as context.

## Boundary

The card is not runtime evidence.

It does not replace M36 runtime capture, M37 required evidence audit, Telegram smoke evidence, M42 review, M20 decision, or pilot evidence.
