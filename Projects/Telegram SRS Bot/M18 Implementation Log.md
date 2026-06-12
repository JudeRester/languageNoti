# M18 Implementation Log

Status: in-progress

## 2026-06-12

An operational MVP smoke checklist was added for runtime verification.

## Goal

Make the current MVP loop verifiable once Node.js, npm, PostgreSQL, and a Telegram sandbox bot are available.

## Completed Work

- Added `docs/m18-mvp-smoke-checklist.md`.
- Covered build, Prisma, command loop, planning, sending, exposure callbacks, review callbacks, weak review priority, and `/today` state checks.
- Documented expected DB evidence for each runtime step.
- Documented current known gaps, including missing npm runtime and pending reviewed count updates.

## Not Yet Verified

The checklist itself cannot be executed in this workspace because `node` and `npm` are not on PATH.

## Next Work

1. Add `daily_learning_states.reviewed_count` updates from review answers.
2. Run the M18 checklist in a real local runtime.
3. Generate Prisma migration files once npm/Prisma are available.
