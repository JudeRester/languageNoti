# M41 Implementation Log

Status: implemented

## 2026-06-12

Added a project entrypoint for onboarding and runtime handoff.

## Completed Work

- Added root `README.md`.
- Linked the shortest runtime path, readiness snapshot, product overview, stack rationale, and verification gates.
- Made the current no-go state visible from the repository root.
- Repeated the key safety rules for `.env`, `evidence/`, Telegram sends, data notice, and recurring scheduling.
- Connected this milestone from the Obsidian project index and milestone log.

## Decision

Use the root README as the first file for a new operator or future agent.

Use `NEXT-RUNTIME-STEPS.md` as the first file only after the operator is already on a real runtime machine.

## Verification

Documentation-only milestone.

Runtime execution remains pending until Node.js, npm, Docker/PostgreSQL, and a Telegram sandbox bot are available.
