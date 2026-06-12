# M30 Implementation Log

Status: implemented, evidence helper

## 2026-06-12

Added an evidence run initializer for MVP verification.

## Goal

Make each runtime verification attempt start with the same local evidence structure:

- commit hash
- git status
- prerequisite diagnostics
- checklist template
- links to the canonical evidence flow

## Completed Work

- Added `scripts/new-evidence-run.ps1`.
- The script creates `evidence/mvp-<timestamp>` or `evidence/mvp-<timestamp>-<name>`.
- It writes `commit.txt`, `git-status.txt`, `README.md`, and `CHECKLIST.md`.
- It writes `git-diff-stat.txt` so dirty worktree evidence is easier to audit.
- It runs `scripts/preflight-diagnostics.ps1` and saves text and JSON output unless `-SkipDiagnostics` is passed.
- It records diagnostics exit codes without failing the initializer when prerequisites are missing.
- Updated M21 and M23 docs to route evidence collection through the initializer.

## Design Notes

- The generated evidence folder is ignored by git.
- The initializer does not read or print `.env` secrets.
- Diagnostics remain prerequisite triage only.
- The M21 runtime commands, M18 smoke checklist, and M20 go/no-go gate remain required.

## Local Result In This Workspace

The initializer runs successfully and writes ignored evidence folders.

The captured diagnostics correctly report that this workspace is still missing:

- Node.js
- npm
- Docker
- `.env`

## Next Work

1. Run the initializer on the actual pilot machine.
2. Execute M21 command captures into the generated folder.
3. Complete M18 and M20 evidence using the generated checklist.
