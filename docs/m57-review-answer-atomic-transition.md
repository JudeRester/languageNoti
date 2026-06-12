# M57 Review Answer Atomic Transition

Status: draft

## Purpose

Make review answer persistence and the following review session transition one repository contract.

M56 prevented Telegram from showing successful progress when a later transition write failed. M57 tightens the persistence boundary so the Prisma repository records the answer and advances or completes the session inside the same transaction.

## Behavior

`saveAnswer` now receives a transition intent:

- `advance` with the next sequence for non-final answers
- `complete` for the final answer

For Prisma persistence, answer creation, review item updates, vocabulary counters, daily reviewed count, and the session transition happen inside one transaction. If the session transition updates no rows, the repository throws an internal rollback signal and returns `stale` after the transaction aborts.

## Boundary

M57 only changes the answer path.

Abandon and expired-session status updates remain separate single-transition operations with the M56 false-result guard.

## Evidence

Unit coverage now checks:

- service passes advance and complete transition intent into answer persistence
- service does not show success when answer persistence returns stale
- Prisma answer persistence advances or completes the session in the same save path
- transition failure returns stale and skips post-transition vocabulary/daily effects
