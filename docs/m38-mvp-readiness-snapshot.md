# M38 MVP Readiness Snapshot

Status: updated for Linux/Bash runtime standard

## Snapshot

The MVP is implementation-heavy but not runtime-proven.

```text
Do not start the 1-user pilot yet.
Do not enable recurring scheduling.
Next: clear build/test blockers, then run the Linux evidence path.
```

Use [Next Runtime Steps](../NEXT-RUNTIME-STEPS.md).

## Implemented

- Telegram MVP command surface
- user/settings/vocabulary persistence
- exposure planning and persisted batches
- send-once with DB claim and lock-owner guards
- exposure and Review callbacks
- persisted Review sessions and answers
- carryover/backlog and weak-review priority
- Linux/Bash diagnostics, capture, blocker cards, sender checks, and evidence profiles
- optional Docker Compose PostgreSQL convenience path

## Locally Proven

- dependency installation with Node.js 22.23.1 and npm 10.9.8
- Prisma schema validation and the committed migration against `language_noti`
- application preflight with `"ok": true`
- Linux static contract audit with zero failures and warnings

## Not Proven

- passing TypeScript build; current strict optional-property and test-index type errors remain
- passing tests; 150 of 151 currently pass and one repository fixture fails
- Telegram command and callback smoke
- real `plan:once`, sender-state, and `send:once` evidence
- M20 decision
- 7-day pilot metrics

## Current Workspace

Available:

- Ubuntu 24.04 LTS
- Bash 5.2
- Node.js 22.23.1
- npm 10.9.8
- PostgreSQL client 16.14
- `jq` 1.7
- Git 2.43
- PostgreSQL 16.14 accepting connections on `localhost:5432`
- `language_noti_app` connected to `language_noti`
- one applied migration and passing preflight

Optional and absent:

- Docker/Podman
- PowerShell

Docker and PowerShell are not blockers under the Linux standard. Build/test fixes and runtime evidence are still required.

## Execution Order

1. Fix the TypeScript build errors and the failing repository fixture.
2. Re-run build, tests, preflight, and the static audit from a clean commit.
3. Create an evidence folder with `./scripts/new-evidence-run.sh --name runtime`.
4. Refresh blockers until precheck passes.
5. Capture non-send runtime gates.
6. Run Telegram command smoke.
7. Capture send and callback evidence.
8. Audit pre-M42 and pre-M20 profiles.
9. Start the manual 7-day pilot only after M20 go.

## Scheduler Position

Recurring scheduling remains no-go. Use manual `plan:once` and `send:once` until M18, M20, and M33 pass and stale/failed-send policies are accepted.

## Decision

Current decision: `no-go` for pilot and recurring scheduling because build/test, Telegram, runtime, and pilot evidence is still missing.
