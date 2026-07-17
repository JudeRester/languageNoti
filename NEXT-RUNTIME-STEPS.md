# Next Runtime Steps

Status: current — Linux/Bash operator path

Current position: Gates A-G, M18, M21, consent, and the timed stop drill passed. M42 is Red and M20 is explicit no-go because the current manifest lacks plan/send/exposure provenance.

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

## 3. Completed Evidence Baseline

The Telegram command, plan/send, read-only, Review, and weak-priority paths have already been exercised. M18 is reconciled and the current `mvp-20260717-142442-m21-reconciliation` pack passes the `db-evidence` profile with zero required failures. Do not create another real send merely to repeat those interactions.

Review the existing local runs and consolidate the required references into the intended evidence pack:

- `mvp-20260717-122900-gate-b-sender-guard`
- `mvp-20260717-131624-gate-c-planning`
- `mvp-20260717-132711-gate-d-send`
- `mvp-20260717-134129-gate-ef-callbacks`
- `mvp-20260717-141744-sender-policy-snapshot`

The completed reconciliation covers:

- users, settings, vocabulary, and daily state
- exposure batches, items, events, and duplicate checks
- Review sessions, items, answers, and duplicate checks
- carryover, weak answers, next-plan priority, and `/today`
- commit/database/bot provenance for each runtime artifact

The final pre-M42 review must explicitly note that Telegram proof originated on earlier clean commits while the `9ad81ba` M21 pack verifies the latest committed runtime and database state.

## 4. Timed Stop Drill — Complete

The user is paused, polling is stopped, sender risk is 0, and the 2026-07-18 09:00 batch remains scheduled with attempt 0 and no lock/send timestamp. The measured pause-to-confirmation time was approximately 29 seconds.

## 5. Audit Result

```bash
./scripts/check-sender-state.sh --env .env --fail-on-risk

./scripts/audit-evidence-pack.sh \
  --evidence-path "$evidence" \
  --profile db-evidence

./scripts/audit-evidence-pack.sh \
  --evidence-path "$evidence" \
  --profile pre-m42
```

The `db-evidence` profile passes. `pre-m42` and `pre-m20` each have exactly three required failures and zero warnings:

- runtime manifest required plan/send/exposure steps
- `includeSend`
- `includeExposureOnce`

## 6. M42 And M20 — No-Go Recorded

M42 is Red and M20 is no-go. REFERENCE ONLY files preserve earlier clean-run lineage but do not replace current manifest provenance.

The next permitted readiness action is a new clean evidence run during an allowed window with explicit authorization to resume the user and perform one controlled, manifest-backed send/exposure/callback path. Until then, do not run `send:once`.

## 7. Pilot Boundary

- Recurring scheduling stays disabled unless M33 is separately accepted.
- Keep the user paused until a new controlled verification or M20 authorizes the pilot.
- Record M46 daily evidence only after M20 is `go`.

## Reference

- [Documentation Index](./docs/README.md)
- [MVP Readiness Snapshot](./docs/m38-mvp-readiness-snapshot.md)
- [Verification Gates](./Projects/Telegram%20SRS%20Bot/Verification%20Gates.md)
- [Sender State Diagnostics](./docs/m34-sender-state-diagnostics.md)
- [Evidence Pack Audit](./docs/m37-evidence-pack-audit.md)
