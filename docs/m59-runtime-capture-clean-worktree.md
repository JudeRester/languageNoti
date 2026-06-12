# M59 Runtime Capture Clean Worktree

Status: draft

## Purpose

Keep runtime evidence tied to the recorded commit.

Before M59, `new-evidence-run.ps1` recorded git status and diff stat, but `capture-runtime-evidence.ps1` could still run runtime gates on an uncommitted worktree. That makes evidence harder to trust because the command output may prove local edits rather than the commit written in `commit.txt`.

## Behavior

`scripts/capture-runtime-evidence.ps1` now checks `git status --short` at startup.

By default:

- a dirty worktree stops capture before runtime commands run
- `runtime-capture-manifest.json` is still written
- the manifest records `worktreeDirty`, `gitStatusAtStart`, and `allowDirtyWorktree`
- the script exits nonzero

`-AllowDirtyWorktree` allows the capture to proceed for debugging, but dirty captures are not passing MVP evidence.

`scripts/audit-evidence-pack.ps1` now fails runtime manifest checks when `worktreeDirty` is true.

## Boundary

M59 does not run Node, npm, Prisma, PostgreSQL, or Telegram.

It only guards the evidence capture path so later runtime evidence can be traced to a clean commit.
