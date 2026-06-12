# M36 Runtime Evidence Capture

Status: draft

## Goal

Capture the repeatable M21 runtime command evidence into one local evidence folder.

This script is a convenience wrapper. It does not replace the manual Telegram command smoke, screenshots, review callbacks, M18 checklist, M20 go/no-go decision, or M6 pilot evidence.

## Safe Default

Run the M60 precheck before capture:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\runtime-evidence-precheck.ps1
```

By default, the script captures non-send runtime gates only:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\capture-runtime-evidence.ps1
```

Send steps are opt-in:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\capture-runtime-evidence.ps1 -IncludeSend -FailOnSenderRisk
```

The worktree must be clean by default. Runtime evidence should prove the recorded commit, not uncommitted local edits.

If a deliberate dirty capture is needed for debugging, use `-AllowDirtyWorktree`. Dirty captures do not count as passing MVP evidence.

## Existing Evidence Folder

Use an existing evidence folder:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\capture-runtime-evidence.ps1 -EvidencePath "evidence\mvp-YYYYMMDD-HHMMSS"
```

Use Docker Compose for the sender state diagnostic:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\capture-runtime-evidence.ps1 -IncludeSend -UseDockerComposeForSenderState
```

## Captured Files

Default runtime gates:

- `01-npm-install.txt`
- `02-prisma-validate.txt`
- `03-prisma-generate.txt`
- `04-prisma-migrate-deploy.txt`
- `05-preflight.txt`
- `06-build.txt`
- `07-test.txt`
- `runtime-capture-manifest.json`

After M85, `runtime-capture-manifest.json` also records `commit`. M37 requires that commit to match `commit.txt`, and requires the manifest `evidencePath` to match the audited evidence folder.

With `-IncludeSend`:

- `11-plan-once.txt`
- `12-sender-state-before-send.txt`
- `13-send-once.txt`

With `-IncludeExposureOnce`:

- `38-exposure-once.txt`
- `runtime-capture-manifest.json` records `includeExposureOnce: true`
- `runtime-capture-manifest.json` records a non-skipped `exposure once -> 38-exposure-once.txt` step with exit code `0`

For `exposure-callback`, `pre-m42`, or `pre-m20` audits, capture send and exposure-once evidence in the same manifest-backed run:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\capture-runtime-evidence.ps1 -EvidencePath $evidence -IncludeSend -IncludeExposureOnce -FailOnSenderRisk -Redact
```

Each capture run rewrites `runtime-capture-manifest.json`; a later exposure-only capture would remove the manifest proof that send evidence was captured.

## Options

- `-EvidencePath`: capture into an existing folder.
- `-Root`: root folder for a new evidence folder.
- `-Name`: suffix for a new evidence folder when `-EvidencePath` is omitted.
- `-EnvPath`: load env vars before running commands.
- `-UseDockerComposeForSenderState`: run M34 sender state diagnostic through Docker Compose.
- `-IncludeSend`: capture `plan:once`, sender-state diagnostic, and `send:once`.
- `-IncludeExposureOnce`: also capture the combined planner/sender command.
- `-FailOnSenderRisk`: pass `-FailOnRisk` to M34 before `send:once`.
- `-SkipInstall`: skip `npm install`.
- `-SkipEvidenceDiagnostics`: skip diagnostics when creating a new evidence folder.
- `-AllowDirtyWorktree`: allow capture even when `git status --short` is not clean. This is for debugging only.
- `-ContinueOnFailure`: keep capturing later steps after a command fails.
- `-Redact`: redact `DATABASE_URL` and `TELEGRAM_BOT_TOKEN` values loaded from `.env`.
- `-DryRun`: write the command manifest without executing commands.

## Failure Behavior

By default, the script stops on the first failed step, writes the step output, writes `runtime-capture-manifest.json`, and exits nonzero.

When it stops early, the manifest records:

- `stoppedByFailure`
- `failureMessage`
- `worktreeDirty`
- `gitStatusAtStart`

With `-ContinueOnFailure`, it keeps going and records all exit codes in `runtime-capture-manifest.json`.

Even with `-ContinueOnFailure`, send steps are skipped when any runtime gate has failed.

Any failed step means the runtime gate is not passed.

If `worktreeDirty` is true, the evidence pack is not passing runtime evidence even if command exit codes are zero.

## Boundaries

The script does not:

- start the bot polling process
- interact with Telegram
- capture screenshots
- decide pilot go/no-go
- prove recurring scheduler readiness
- replace M18, M20, M21, or M6

Run M18 and M20 manually after this capture.

Before review, audit the evidence folder with [M37 Evidence Pack Audit](./m37-evidence-pack-audit.md).

Dry-run manifests are useful for checking script shape, but M37 treats them as non-passing evidence.

After M82, M37 also treats `38-exposure-once.txt` as insufficient when `-RequireExposureOnce` is used unless `runtime-capture-manifest.json` records `includeExposureOnce: true` and a passing `exposure once -> 38-exposure-once.txt` step.
