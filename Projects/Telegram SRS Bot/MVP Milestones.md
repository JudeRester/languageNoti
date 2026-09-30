# MVP Milestones

Status: active

## Current Milestone

**M6 is incomplete: the 2026-08-27 through 2026-09-02 run passed technical continuity but closed `revise` on product evidence.**

M0-M5 product capabilities, M7-M13 technical slices, and multilingual decisions D-01 through D-08 are implemented. The final run represented all seven dates and sent 26/26 due batches without a safety violation. Final feedback reported low pressure and two Telegram UX defects; those defects are now fixed in code and automated-verified (2026-09-28: build clean, 186/186 tests) but await user-visible acceptance on a real client. Review started for 4/26 batches (15.4%, a per-batch measure); the historical 50% target is unresolved and its denominator is itself undefined (per-batch vs per-day) and gates only the simulation `mvpReady` boolean with no runtime effect. No new run is authorized. See [M6 Remaining Work Context](../../docs/m6-remaining-work-context-2026-09-28.md).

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
| M1 | User and Vocabulary Loop | complete | Gate B passed |
| M2 | Schedule Planner | complete | Gate C passed |
| M3 | Exposure Sender | complete | Gate D passed |
| M4 | Review Session | complete | Gates E-F passed |
| M5 | Carryover and Backlog | complete | Gate G passed; carryover/backlog stayed zero for seven dates |
| M7 | Persistence Slice | complete | local DB/runtime passed |
| M8 | Planner Persistence | complete | Gate C passed |
| M9 | Sender Persistence | complete | Gate D passed |
| M10 | Run Once Execution Loop | complete | Gates C-D passed |
| M11 | Review Persistence | complete | Gate F DB evidence passed |
| M12 | Review Callback Wiring | complete | Gate F Telegram proof passed |
| M13 | Exposure-To-Review Callback | complete | Gate E Telegram/DB proof passed |
| M6 | Pilot Readiness | **revise/incomplete** | technical run and feedback complete; UX fixes code-complete/verified, awaiting user acceptance; success criterion (and its denominator) unresolved |

## Product Capability Milestones

### M0 Foundation

Scope: Node.js/TypeScript project, grammY entrypoint, Prisma/PostgreSQL, environment validation, timezone helpers, send wrapper, and schema.

Completion: migration, preflight, build, tests, and clean-commit runtime capture pass.

### M1 User and Vocabulary Loop

Scope: `/start`, `/help`, `/add`, `/remove`, `/list`, `/today`, `/settings`, `/language`, `/pause`, and `/resume`, with multiple stored learning profiles and one active profile.

Completion: commands update the intended PostgreSQL rows and duplicate vocabulary is prevented.

### M2 Schedule Planner

Scope: local learning date, batch sizing, allowed-window slots, persisted batches/items, and idempotency.

Completion: repeated planning does not duplicate the same user/date batch and policy limits are respected.

### M3 Exposure Sender

Scope: atomic due-batch claim, Telegram send, sent/failed recording, events, counters, and pause enforcement.

Completion: one batch is delivered at most once and unrecorded outcomes stop execution.

### M4 Review Session

Scope: explicit Exposure CTA entry, 3-item Review, pre-reveal-on-question recall, source-card replacement, meaning reveal, Next, hints, response time, stale/duplicate/wrong-user safety, and persisted state.

Completion: callback and DB evidence proves one recall answer per sequence, idempotent reveal/advance transitions, and atomic persisted state.

There is no standalone `/review` command in v0.1.

### M5 Carryover and Backlog

Scope: daily state, carryover cap, backlog separation, weak-answer priority, and `/today` reconciliation.

Completion: runtime and pilot evidence shows bounded carryover/backlog and correct priority.

### M6 Pilot Readiness

Scope: M18 smoke, M21 DB evidence, M42 operator review, M20 go/no-go, stop controls, data notice, and 7-day pilot metrics.

Completion requires all of the following:

- Gate A-H requirements are satisfied.
- M20 explicitly records go.
- recurring scheduling is off unless a new dated M33/M20 decision accepts a bounded trigger.
- one pilot user completes the 7-day run without an unresolved stop condition.
- final M46 metrics and qualitative feedback are reviewed.
- product thresholds are met or explicitly revised before the run starts.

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
Gates A-G and scoped Gate H passed
  -> fixed one-user M33 coordinator completed seven dates
  -> technical continuity and safety passed
  -> product evidence closed revise
  -> read-only and Review card-flow fixes now code-complete and automated-verified (186/186); await user-visible acceptance
  -> fix the Review-start denominator, then resolve the success threshold
  -> require a new dated decision before another run
```

See [Verification Gates](./Verification%20Gates.md) for pass conditions and [Next Runtime Steps](../../NEXT-RUNTIME-STEPS.md) for commands.
