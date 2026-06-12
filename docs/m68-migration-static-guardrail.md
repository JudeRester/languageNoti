# M68 Migration Static Guardrail

Status: draft

## Purpose

Extend the M66 static contract audit to catch obvious drift between the MVP schema contract and the committed initial migration SQL.

This is useful in the current workspace because PostgreSQL and Prisma runtime commands are unavailable.

## Behavior

`scripts/static-contract-audit.ps1` now checks the initial migration SQL for:

- required `CREATE TYPE` enum statements
- required `CREATE TABLE` statements
- key unique indexes
- key foreign key constraints
- review source exposure batch `ON DELETE SET NULL`
- cascade delete relationships

## Boundary

These checks are string-based guardrails only.

They can catch obvious missing migration pieces, but they do not replace `prisma validate`, `prisma migrate deploy`, PostgreSQL execution, build, tests, Telegram smoke, M20 approval, or pilot evidence.

A passing M68 check means the expected contract text is present. It does not mean PostgreSQL accepted the migration.
