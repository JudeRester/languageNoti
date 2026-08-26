# M66 Static Contract Audit

Status: current — Linux/Bash

## Purpose

Catch repository and Linux handoff drift before runtime evidence collection without requiring Node.js or a running database.

## Commands

```bash
./scripts/static-contract-audit.sh
./scripts/static-contract-audit.sh --json
```

## Checks

- required Bash operator scripts and active runtime documents
- Bash syntax for `scripts/*.sh`
- Node.js/npm minimum engines
- current M6 release decision, including incomplete/revise pilot closure
- planner defaults
- explicit planning-instant capture, strict future-slot filtering, and stable canonical slot sequence
- time-exhausted carryover persistence and stored-plan daily-state recovery
- Prisma idempotency and Review uniqueness contracts
- sender unrecorded-outcome contracts
- Review transaction guard
- Linux/Bash documentation and optional-Docker decision
- absence of Windows execution commands in active operator documents

The precheck runs this audit as a required repository gate. New evidence folders capture its text and JSON output.

## Boundary

This is a string- and syntax-based guardrail. It does not prove dependency installation, Prisma validation, migration acceptance, build, tests, Telegram delivery, M20 approval, or pilot readiness.
