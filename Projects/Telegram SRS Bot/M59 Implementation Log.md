# M59 Implementation Log

Status: draft

## Goal

Prevent runtime evidence capture from silently proving uncommitted local changes.

## Changes

- Added a clean-worktree guard to `scripts/capture-runtime-evidence.ps1`.
- Added `-AllowDirtyWorktree` for deliberate debugging captures.
- Added manifest fields for `allowDirtyWorktree`, `worktreeDirty`, and `gitStatusAtStart`.
- Updated `scripts/audit-evidence-pack.ps1` so dirty runtime manifests fail audit.
- Updated runtime docs and generated evidence next-step cards with the clean-worktree stop rule.
- Added `docs/m59-runtime-capture-clean-worktree.md`.

## Verification

- Dirty worktree captures stop before runtime commands and still write `runtime-capture-manifest.json`.
- Evidence audit treats dirty manifests as failing evidence.

## Boundary

M59 is an evidence integrity guard.

It does not change product behavior, Telegram callbacks, scheduling, persistence, or pilot go/no-go criteria.
