# MVP Milestones

Status: active

## Current Milestone

**M6 Pilot Readiness is in progress and remains no-go.**

M0-M5 product capabilities and M7-M13 technical slices are implemented, and Gate A runtime evidence passes. Telegram sandbox, plan/send, callback, database snapshot, M42, and M20 evidence remain.

## How To Read The Numbers

The original plan inserted persistence and callback slices as M7-M13 after defining M6. Preserve these IDs for links, but do not interpret the number as one linear completion percentage.

- M0-M5: product capability milestones
- M7-M13: technical persistence and callback slices supporting M0-M5
- M6: release milestone for the 1-user pilot
- M14-M86: historical work-item IDs, documented separately

## Status Summary

| ID | Milestone | Implementation | Runtime/pilot proof |
| --- | --- | --- | --- |
| M0 | Foundation | complete | Gate A passed |
| M1 | User and Vocabulary Loop | complete | Telegram proof pending |
| M2 | Schedule Planner | complete | real plan evidence pending |
| M3 | Exposure Sender | complete | sandbox send evidence pending |
| M4 | Review Session | complete | callback evidence pending |
| M5 | Carryover and Backlog | complete | runtime/pilot evidence pending |
| M7 | Persistence Slice | complete | local DB/runtime passed |
| M8 | Planner Persistence | complete | real plan evidence pending |
| M9 | Sender Persistence | complete | real send evidence pending |
| M10 | Run Once Execution Loop | complete | plan/send capture pending |
| M11 | Review Persistence | complete | callback DB evidence pending |
| M12 | Review Callback Wiring | complete | Telegram callback proof pending |
| M13 | Exposure-To-Review Callback | complete | Telegram callback proof pending |
| M6 | Pilot Readiness | **in progress** | M20 is not decided |

## Product Capability Milestones

### M0 Foundation

Scope: Node.js/TypeScript project, grammY entrypoint, Prisma/PostgreSQL, environment validation, timezone helpers, send wrapper, and schema.

Completion: migration, preflight, build, tests, and clean-commit runtime capture pass.

### M1 User and Vocabulary Loop

Scope: `/start`, `/help`, `/add`, `/remove`, `/list`, `/today`, `/settings`, `/pause`, and `/resume`.

Completion: commands update the intended PostgreSQL rows and duplicate vocabulary is prevented.

### M2 Schedule Planner

Scope: local learning date, batch sizing, allowed-window slots, persisted batches/items, and idempotency.

Completion: repeated planning does not duplicate the same user/date batch and policy limits are respected.

### M3 Exposure Sender

Scope: atomic due-batch claim, Telegram send, sent/failed recording, events, counters, and pause enforcement.

Completion: one batch is delivered at most once and unrecorded outcomes stop execution.

### M4 Review Session

Scope: explicit Exposure CTA entry, 3-item Review, hints, answers, response time, stale/duplicate/wrong-user safety, and persisted state.

Completion: callback and DB evidence proves one answer per sequence and atomic session transition.

There is no standalone `/review` command in v0.1.

### M5 Carryover and Backlog

Scope: daily state, carryover cap, backlog separation, weak-answer priority, and `/today` reconciliation.

Completion: runtime and pilot evidence shows bounded carryover/backlog and correct priority.

### M6 Pilot Readiness

Scope: M18 smoke, M21 DB evidence, M42 operator review, M20 go/no-go, stop controls, data notice, and 7-day pilot metrics.

Completion requires all of the following:

- Gate A-H requirements are satisfied.
- M20 explicitly records go.
- recurring scheduling remains off until M33 is accepted.
- one pilot user completes the 7-day run without an unresolved stop condition.
- final M46 metrics are reviewed.

## Technical Slices

| ID | Purpose |
| --- | --- |
| M7 | Connect user and vocabulary commands to Prisma |
| M8 | Persist ordered planner batch snapshots |
| M9 | Persist atomic sender transitions and outcomes |
| M10 | Provide manual plan/send/exposure execution |
| M11 | Persist Review sessions, items, and answers |
| M12 | Wire Review callbacks to the DB-backed service |
| M13 | Start/resume Review from Exposure callbacks |

These slices are implemented and covered by automated tests. Their real Telegram proof belongs to Gates B-G, not to a new product milestone.

## Current Execution Sequence

```text
Gate A passed
  -> Gate B command smoke
  -> Gate C plan evidence
  -> Gate D send evidence
  -> Gates E/F callback evidence
  -> Gate G carryover reconciliation
  -> M42 operator matrix
  -> M20 go/no-go
  -> M6 7-day pilot
```

See [Verification Gates](./Verification%20Gates.md) for pass conditions and [Next Runtime Steps](../../NEXT-RUNTIME-STEPS.md) for commands.
