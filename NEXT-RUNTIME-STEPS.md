# Next Runtime Steps

Status: current — Linux/Bash operator path

Use this on Linux with Bash 5+, Node.js 22+, npm 10+, `jq`, Git, host `psql`, network access, a Telegram sandbox bot token, and a PostgreSQL 16 database reachable through `DATABASE_URL`.

Docker is optional. It is one way to provide PostgreSQL, not a runtime requirement.

## 0. Stop Rules

Stop and do not send Telegram messages when any item is true:

- `git status --short` is not clean before passing evidence capture.
- `npm run preflight` does not report `"ok": true`.
- Prisma migration, build, or tests fail.
- `DATABASE_URL` targets the wrong database.
- M37 audit has required failures.
- sender-state diagnostics report unexplained stale, duplicate, window, max-pings, paused-user, or repeated-attempt risks.
- `send:once` or `exposure:once` reports an unrecorded outcome.
- the pilot user has not received the data notice.

Recurring scheduling remains off.

## 1. Prepare Environment

```bash
cp .env.example .env
${EDITOR:-vi} .env
source ./scripts/load-env.sh .env

: "${DATABASE_URL:?DATABASE_URL missing}"
: "${TELEGRAM_BOT_TOKEN:?TELEGRAM_BOT_TOKEN missing}"
```

Required `.env` intent:

- `APP_ENV=development`
- `DATABASE_URL` points to the intended PostgreSQL 16 database
- `TELEGRAM_BOT_TOKEN` is a sandbox token, not `replace-me`

## 2. Run Dependency-Free Diagnostics

```bash
bash --version
node --version
npm --version
psql --version
jq --version

./scripts/preflight-diagnostics.sh
./scripts/static-contract-audit.sh
./scripts/runtime-evidence-precheck.sh
```

JSON output is available with `--json`. These commands are blocker triage, not MVP evidence.

## 3. Provide PostgreSQL 16

The application only consumes `DATABASE_URL`; choose one path.

For account terminology and host-role creation, use [PostgreSQL Account Setup](./docs/postgresql-account-setup.md). The recommended application role is `language_noti_app`; do not assume the host `postgres` role has password `postgres`.

### Existing host or remote PostgreSQL

```bash
pg_isready -d "$PSQL_DATABASE_URL"
psql "$PSQL_DATABASE_URL" -XAtqc 'select version();'
```

### Optional Docker Compose PostgreSQL

```bash
npm run db:up
npm run db:logs
```

Stop log streaming with `Ctrl+C` after the service is healthy. Docker users still run evidence queries through host `psql` and the published `DATABASE_URL`.

## 4. Create an Evidence Folder

```bash
./scripts/new-evidence-run.sh --name runtime
evidence="evidence/mvp-YYYYMMDD-HHMMSS-runtime"
```

Do not commit `evidence/`.

If `RUNTIME-BLOCKERS.md` says `NOT PASSED`, fix required failures and refresh it:

```bash
./scripts/update-runtime-blockers.sh --evidence-path "$evidence"
```

Continue only after it says `PRECHECK PASSED - RUNTIME EVIDENCE STILL REQUIRED`.

## 5. Capture Non-Send Runtime Gates

```bash
./scripts/capture-runtime-evidence.sh \
  --evidence-path "$evidence" \
  --redact
```

Required outputs:

- `01-npm-install.txt`
- `02-prisma-validate.txt`
- `03-prisma-generate.txt`
- `04-prisma-migrate-deploy.txt`
- `05-preflight.txt`
- `06-build.txt`
- `07-test.txt`
- `runtime-capture-manifest.json`

If `package-lock.json` exists, capture uses `npm ci`; otherwise it uses `npm install`. Commit a lockfile before final gate evidence for reproducibility.

## 6. Start the Bot and Run Command Smoke

Open a second Bash terminal:

```bash
source ./scripts/load-env.sh .env
npm run dev
```

In the Telegram sandbox chat:

```text
/start
/add inevitable - impossible to avoid
/add subtle - not obvious
/add maintain - keep going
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

Save redacted logs or screenshots as:

- `09-telegram-command-smoke.png`
- `10-telegram-settings-remove-pause.png`

## 7. Capture Plan and Send

Only continue after runtime gates and command smoke pass. Complete settings commands before planning; existing planned batches are not rewritten by later settings changes.

```bash
./scripts/capture-runtime-evidence.sh \
  --evidence-path "$evidence" \
  --include-send \
  --fail-on-sender-risk \
  --redact
```

Required outputs:

- `11-plan-once.txt`
- `12-sender-state-before-send.txt`
- `13-send-once.txt`

Manual diagnostic equivalent:

```bash
npm run plan:once
./scripts/check-sender-state.sh --fail-on-risk
npm run send:once
```

Manual commands are diagnostic only because they do not update the runtime manifest.

For callback-focused evidence, use one manifest-backed capture:

```bash
./scripts/capture-runtime-evidence.sh \
  --evidence-path "$evidence" \
  --include-send \
  --include-exposure-once \
  --fail-on-sender-risk \
  --redact
```

## 8. Exercise Callbacks

In Telegram:

- tap the exposure read/open button
- tap the Review CTA
- answer at least one Review item
- try one duplicate or stale-looking callback when safe

Save evidence as:

- `39-exposure-callback-smoke.png`
- `40-review-callback-smoke.png`

Collect SQL snapshots using [M21 Runtime Evidence Queries](./docs/m21-runtime-evidence-queries.md), then run:

```bash
./scripts/audit-evidence-pack.sh \
  --evidence-path "$evidence" \
  --profile exposure-callback
```

## 9. Complete Local Templates

In the evidence folder:

- fill `DATA-NOTICE.md`
- update `CHECKLIST.md`
- review or execute `STOP-DRILL.md`
- fill `SENDER-RECOVERY-NOTE.md` only when sender risk appears
- leave `M42-OPERATOR-MATRIX.md` as `NOT REVIEWED` until M37 passes
- leave `M20-DECISION.md` as `NOT DECIDED` until M42 is complete

## 10. Audit Before M42

```bash
./scripts/audit-evidence-pack.sh --list-profiles
./scripts/audit-evidence-pack.sh \
  --evidence-path "$evidence" \
  --profile pre-m42
```

Do not treat a failing pack as passing evidence.

## 11. Apply M42 and M20

Fill `M42-OPERATOR-MATRIX.md`. If M42 is red or any immediate no-go is true, set M20 to no-go and do not start the pilot.

Then fill `M20-DECISION.md` and run:

```bash
./scripts/audit-evidence-pack.sh \
  --evidence-path "$evidence" \
  --profile pre-m20
```

## 12. Run the Manual Pilot

Only after M20 is `go`, run the 1-user pilot with manual `plan:once` and `send:once`.

During and after the pilot, fill:

- `M46-DAILY-PILOT-LOG.md`
- `M46-FINAL-METRICS.md`

Then audit:

```bash
./scripts/audit-evidence-pack.sh \
  --evidence-path "$evidence" \
  --profile post-pilot \
  --warn-only
```

Do not enable recurring scheduling until M33 is accepted with evidence.

## Out of Scope

This checklist does not create a Telegram bot token, provision production infrastructure, enable recurring scheduling, or treat dry-run manifests as passing evidence.
