# Next Runtime Steps

Status: current — 2026-08-19 through 2026-08-25 run closed incomplete/revise; no new exposure run authorized

Last verified: 2026-08-26 on Linux/Bash and PostgreSQL 16; database preflight and Telegram identity pass, sender risk is zero

The separately bounded restart delivered one six-item batch on 2026-08-19. The next six intended dates have no runtime or operator evidence and cannot be counted as represented dates. The run has one of seven represented dates, fails the minimum four exposure dates, and lacks final user feedback. M6 remains incomplete, the result is `revise`, and another manual run is not authorized under the same arrangement. Recurring scheduling remains disabled.

Docker is optional. Use the configured PostgreSQL database through `DATABASE_URL` and host `psql`.

## 0. Scope And Stop Rules

The former GO decision authorized the now-closed run's:

- one Telegram pilot user;
- seven user-local pilot dates;
- `Asia/Seoul`, a user-configurable same-day allowed window (currently 16:00-21:00), and maximum two pings/day;
- reviewed manual/custom German-to-Korean senses;
- explicit `plan:once` and `send:once` operations with daily M46 evidence.

No new exposure run is currently authorized. The former decision did not and still does not authorize recurring scheduling, multi-timezone/public operation, unreviewed corpus display, automatic send retries, or catch-up bursts.

Do not plan or send when:

- the user is paused, except a read-only preflight;
- no configured slot remains strictly later than the planning instant and no valid already-planned due batch exists for that date;
- the worktree/runtime no longer matches the verified executable code without proportional re-verification;
- preflight, migration, build, tests, database identity, or Telegram identity is wrong;
- sender-state reports unexplained risk;
- any previous outcome is `sent_unrecorded` or `failed_unrecorded`;
- a stop condition in M20 or Verification Gates is present.

## 1. Current Live State

- Pilot user: active after deliberate `/resume`, timezone `Asia/Seoul`; `/pause` is not required between ordinary pilot days.
- Active learning profile: `de -> ko`, revision 3.
- Active content: 12 manually confirmed custom senses.
- Historical incomplete run: 2026-07-23 KST; six items sent and later opened, zero reviewed, six carryover, zero backlog. Do not include it in restart metrics.
- Closed restart boundary: 2026-08-19 through 2026-08-25; only 2026-08-19 is represented and sent six items once.
- Unrepresented dates: 2026-08-20 through 2026-08-25 have no batch, daily-state, Review, or operator evidence.
- Restart metrics: represented dates 1/7, opened 0/6, Review sessions/answers 0, duplicate/window/max-pings/failed counts 0.
- 2026-07-22 pre-gate evidence: one six-item batch sent once; six opened events; one completed three-answer Review.
- The remaining 2026-07-22 attempt-0 batch was backed up and marked `skipped(expired_learning_date)` on 2026-07-23. It was never delivered and has no exposure events.
- Sender diagnostics after reconciliation: all risk sections empty.
- Shadow corpus: internal only; user display remains blocked.
- Bot polling: `language-noti-bot.service` enabled and active for commands/callbacks; zero restarts at verification.
- Recurring planner/sender: disabled.
- User-manager boundary: `Linger=no`; terminal closure is covered while the user manager remains active, but post-logout/reboot startup is not guaranteed.

The 2026-07-22 qualification activity and 2026-07-23 incomplete-run activity are excluded from the closed restart-run metrics.

## 2. Before Any New Pilot Run

Do not run `plan:once`, `send:once`, or `exposure:once` for a new pilot date yet. Command/callback polling is restored without a timer; preserve recurring planner/sender disablement and choose one of:

- documented daily operator coverage for every intended local date; or
- implementation and acceptance of M33 before recurring planning/sending.

Load and inspect the runtime:

```bash
cd /home/jude/langTi/languageNoti
source "$HOME/.nvm/nvm.sh"
source ./scripts/load-env.sh .env
export MULTILINGUAL_PROFILES_ENABLED=true

git status --short
pg_isready -d "$PSQL_DATABASE_URL"
npm run preflight
./scripts/check-sender-state.sh --env .env --fail-on-risk
```

Expected before planning: a clean tracked worktree after this commit, PostgreSQL accepting connections, preflight `ok: true`, sender risk 0, and an active user.

If the user is paused, the user sends `/resume` once and the operator confirms persisted active status. An already-active user does not repeat it daily; `/resume` itself never plans or sends.

## 3. Plan By User-Local Date

At any operator-selected time while a configured user-local slot remains strictly in the future:

```bash
npm run plan:once
./scripts/check-sender-state.sh --env .env --fail-on-risk
```

Inspect:

- `learning_date` equals the intended `Asia/Seoul` date;
- scheduled local times lie inside the snapshotted user-configured allowed window;
- UTC instants correspond to those local times;
- two or fewer batches exist;
- profile/language/policy snapshots are correct;
- no duplicate idempotency key exists.
- the number of currently due batches is exactly the number intentionally authorized for this invocation.

The planner excludes every slot at or before its captured planning instant, preserves each later slot's original sequence, and recomputes capacity/carryover without compression. If no future slot remains, it reports time exhaustion and creates no batch; this does not require `/pause`.

## 4. Send Only At Intended Slots

At each inspected due time:

```bash
./scripts/check-sender-state.sh --env .env --fail-on-risk
npm run send:once
./scripts/check-sender-state.sh --env .env --fail-on-risk
```

`send:once` is a bounded drain, not a one-message command: the current job can process up to 10 due batches. Invoke it only when the inspected due count matches the intended sends. Confirm every reported outcome, persisted Telegram message id, expected exposure events, zero duplicate/window/max-pings violations, and no unrecorded result. Never use it as a read-only check.

## 5. Record Daily Evidence

After interaction:

- reconcile opened events, Review sessions/answers, and `/today`;
- capture planned, sent, opened, reviewed, skipped, failed, carryover, and backlog counts;
- record one or two sentences of user feedback;
- fill the matching M46 local-date row;
- decide continue, pause, lower target, or stop.

All seven local dates must be represented, including time-exhausted, intentionally inactive, or stopped dates.

## 6. Stop Procedure

On any stop trigger:

1. Send `/pause`.
2. Confirm `users.status = paused`.
3. Stop polling if user-level pause is not sufficient or a runtime fault exists.
4. Do not run another `send:once`.
5. Preserve DB, Telegram, sender-state, and command evidence.
6. Fill M44 and M45 before any recovery decision.

## 7. Timezone And Scheduler Boundary

There is no universal “start of day.” The pilot procedure is tied to the user's IANA timezone. Public/multi-timezone operation requires a recurring coordinator that plans per user-local horizon, defines DST/timezone-change behavior, and rejects late catch-up bursts.

The former M20 GO did not accept M33, and its run is now closed. See [User-Local Planning and Timezone Policy](./docs/timezone-planning-policy.md) and [M33 Scheduler Readiness Decision](./docs/m33-scheduler-readiness-decision.md).

## Reference

- [MVP Readiness Snapshot](./docs/m38-mvp-readiness-snapshot.md)
- [Verification Gates](./Projects/Telegram%20SRS%20Bot/Verification%20Gates.md)
- [M20 Pilot Readiness Gate](./docs/m20-pilot-readiness-gate.md)
- [M46 Pilot Daily Evidence](./docs/m46-pilot-daily-evidence.md)
- [System Flow and Architecture](./docs/system-flow-and-architecture.md)
