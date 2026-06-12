# M36 Implementation Log

Status: implemented

## 2026-06-12

Added a runtime evidence capture wrapper for the M21 command sequence.

## Completed Work

- Added `scripts/capture-runtime-evidence.ps1`.
- Added `docs/m36-runtime-evidence-capture.md`.
- Default capture runs non-send runtime gates only.
- Send steps are opt-in through `-IncludeSend`.
- The script writes command output and `runtime-capture-manifest.json` into an evidence folder.
- It supports `-UseDockerComposeForSenderState`, `-FailOnSenderRisk`, `-ContinueOnFailure`, `-Redact`, and `-DryRun`.

## Decision

Keep Telegram command smoke and screenshots manual.

M36 only captures repeatable local command output. It does not start bot polling, interact with Telegram, decide pilot go/no-go, or replace M18/M20.

## Verification

Local dry-run behavior was checked in this workspace.

Full runtime capture remains pending because this workspace does not expose Node.js, npm, Docker/PostgreSQL, or a Telegram sandbox bot.
