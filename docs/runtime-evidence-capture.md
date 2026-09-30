# M36 Runtime Evidence Capture

원 작업 ID: M36

Status: current — Linux/Bash

## Goal

Capture repeatable M21 runtime commands into one evidence folder while preserving command exit codes, commit provenance, and stop rules.

## Safe Default

```bash
./scripts/runtime-evidence-precheck.sh
./scripts/capture-runtime-evidence.sh \
  --evidence-path "$evidence" \
  --redact
```

The worktree must be clean. `--allow-dirty-worktree` is diagnostic-only and cannot produce passing evidence.

## Send and Callback Capture

```bash
./scripts/capture-runtime-evidence.sh \
  --evidence-path "$evidence" \
  --include-send \
  --include-exposure-once \
  --fail-on-sender-risk \
  --redact
```

Use one combined run because each run rewrites `runtime-capture-manifest.json`.

## Captured Files

Default:

- `01-npm-install.txt`
- `02-prisma-validate.txt`
- `03-prisma-generate.txt`
- `04-prisma-migrate-deploy.txt`
- `05-preflight.txt`
- `06-build.txt`
- `07-test.txt`
- `runtime-capture-manifest.json`

With `--include-send`:

- `11-plan-once.txt`
- `12-sender-state-before-send.txt`
- `13-send-once.txt`

With `--include-exposure-once`:

- `38-exposure-once.txt`

## Options

- `--evidence-path PATH`
- `--root DIR`
- `--name NAME`
- `--env PATH`
- `--include-send`
- `--include-exposure-once`
- `--fail-on-sender-risk`
- `--skip-install`
- `--skip-evidence-diagnostics`
- `--allow-dirty-worktree`
- `--continue-on-failure`
- `--redact`
- `--dry-run`

Docker has no capture option. The sender diagnostic uses host `psql` against `DATABASE_URL`.

## Failure Behavior

The script writes or refreshes the manifest after every step. By default it stops after the first failed gate. Failure, skipped, dirty-worktree, and dry-run manifests do not pass M37.

The wrapper does not start bot polling, perform Telegram interactions, create screenshots, approve M20, or run the pilot.
