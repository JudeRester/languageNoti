# Next Runtime Steps

Status: current — Linux/Bash operator path

Current position: Gates A-D passed. Gate E/F callback evidence is in progress; continue with read-only, hint, full Review completion, and stale callback paths.

Docker is optional. Use the configured PostgreSQL 16 database through `DATABASE_URL` and host `psql`.

## 0. Stop Rules

Do not send when:

- the worktree is dirty for a passing capture
- preflight, migration, build, or tests fail
- the database or Telegram sandbox identity is wrong
- sender-state reports unexplained risk
- the data notice has not been approved before pilot activity
- any command reports `sent_unrecorded` or `failed_unrecorded`

Recurring scheduling stays off.

## 1. Load The Runtime

```bash
cd /home/jude/langTi/languageNoti
source "$HOME/.nvm/nvm.sh"
source ./scripts/load-env.sh .env

git status --short
pg_isready -d "$PSQL_DATABASE_URL"
```

Expected: clean Git output and PostgreSQL accepting connections.

## 2. Select An Evidence Run

Create a new clean-commit run when needed:

```bash
./scripts/new-evidence-run.sh --name runtime
evidence="evidence/mvp-YYYYMMDD-HHMMSS-runtime"
```

Then run:

```bash
./scripts/update-runtime-blockers.sh --evidence-path "$evidence" --env .env
./scripts/capture-runtime-evidence.sh \
  --evidence-path "$evidence" \
  --env .env \
  --redact

./scripts/audit-evidence-pack.sh \
  --evidence-path "$evidence" \
  --profile runtime-base
```

Continue only with zero required failures.

## 3. Telegram Command Smoke

Start polling in a dedicated terminal:

```bash
source "$HOME/.nvm/nvm.sh"
source ./scripts/load-env.sh .env
npm run dev
```

In the sandbox chat run:

```text
/start
/help
/add inevitable - impossible to avoid
/add subtle - not obvious
/add maintain - keep going
/add subtle - duplicate check
/remove subtle
/list
/add subtle - not obvious
/settings
/settings n 12
/settings window 09:00 21:00
/settings pings 2
/today
/pause
/resume
```

Save redacted evidence as:

- `09-telegram-command-smoke.png`
- `10-telegram-settings-remove-pause.png`

## 4. Plan And Pre-Send Review

```bash
npm run plan:once
./scripts/check-sender-state.sh --env .env --fail-on-risk
```

Before sending, confirm:

- intended Telegram user and chat
- user status is active
- due batch is inside the allowed window
- no stale/duplicate/repeated-attempt risk
- planned item count is expected

## 5. Capture One Sandbox Send

This step sends a real Telegram sandbox message:

```bash
./scripts/capture-runtime-evidence.sh \
  --evidence-path "$evidence" \
  --env .env \
  --include-send \
  --fail-on-sender-risk \
  --redact
```

Stop immediately on a nonzero exit or unrecorded outcome.

## 6. Exposure And Review Callback Smoke

With the bot polling:

1. tap the read-only CTA and verify the opened event
2. tap the Review CTA on a valid exposure
3. test hint, answer, next question, completion, and exit
4. test repeated/stale callback behavior

Capture:

- `39-telegram-exposure-callback-smoke.png`
- `40-telegram-review-callback-smoke.png`

If a separate exposure-once run is required:

```bash
./scripts/capture-runtime-evidence.sh \
  --evidence-path "$evidence" \
  --env .env \
  --include-exposure-once \
  --fail-on-sender-risk \
  --redact
```

## 7. Capture Database Evidence

Follow [M21 Runtime Evidence Queries](./docs/m21-runtime-evidence-queries.md) for:

- users, settings, vocabulary, and daily state
- exposure batches, items, events, and duplicate checks
- Review sessions, items, answers, and duplicate checks
- carryover, weak answers, and next-plan priority

Do not expose credentials or the Telegram token.

## 8. Audit And Decide

```bash
./scripts/audit-evidence-pack.sh \
  --evidence-path "$evidence" \
  --profile pre-m42

./scripts/audit-evidence-pack.sh \
  --evidence-path "$evidence" \
  --profile pre-m20
```

Then:

1. complete M18
2. complete M42
3. record M20 as explicit go or no-go
4. begin M6 only after go

## Reference

- [Documentation Index](./docs/README.md)
- [MVP Readiness Snapshot](./docs/m38-mvp-readiness-snapshot.md)
- [Verification Gates](./Projects/Telegram%20SRS%20Bot/Verification%20Gates.md)
- [Sender State Diagnostics](./docs/m34-sender-state-diagnostics.md)
- [Evidence Pack Audit](./docs/m37-evidence-pack-audit.md)
