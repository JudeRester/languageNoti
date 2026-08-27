# Next Runtime Steps

Status: current — 2026-08-27 through 2026-09-02 timer active; Day 1 pending first actual send

Last verified: 2026-08-27 on Linux/Bash and PostgreSQL 16; active user scope, polling, database preflight, and sender risk pass

The previous run remains closed `incomplete/revise`. The owner explicitly requested a new pilot, so the new boundary is separate and uses the narrowly accepted M33 coordinator instead of repeating the failed manual continuity model. M6 remains incomplete until final metrics and feedback are reviewed.

Docker is optional. Use the configured PostgreSQL database through `DATABASE_URL` and host `psql`.

## 0. Scope And Stop Rules

The former GO decision authorized the now-closed run's:

- one Telegram pilot user;
- seven user-local pilot dates;
- `Asia/Seoul`, a user-configurable same-day allowed window (currently 16:00-21:00), and maximum two pings/day;
- reviewed manual/custom German-to-Korean senses;
- explicit `plan:once` and `send:once` operations with daily M46 evidence.

The new run is authorized only for the current one active `Asia/Seoul` user and 12 reviewed manual German-to-Korean senses. It does not authorize multi-timezone/public operation, unreviewed corpus display, automatic retries, or catch-up bursts.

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
- Pilot coordinator: enabled and active; first run created 16:00 and 18:30 KST six-item batches, sent zero early messages, and left sender risk at zero.
- User-manager boundary: `Linger=no`; activation is temporarily attended and valid only while the current user manager stays alive. The owner must run `sudo loginctl enable-linger "$USER"` before unattended logout/reboot continuity is claimed.

The 2026-07-22 qualification activity and 2026-07-23 incomplete-run activity are excluded from the closed restart-run metrics.

## 2. Activate The Authorized Pilot

The clean coordinator, evidence pack, and `language-noti-pilot.timer` are installed and active. Do not use the manual `send:once` path alongside it. The current `Linger=no` activation is attended interim operation; enable linger before relying on logout/reboot continuity. Day 1 begins only after an actual send.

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

## 3. Coordinator Operation

Observe the already active one-user coordinator:

```bash
systemctl --user is-enabled language-noti-pilot.timer
systemctl --user is-active language-noti-pilot.timer
systemctl --user list-timers language-noti-pilot.timer
journalctl --user -u language-noti-pilot.service -n 100 --no-pager
```

Each tick rejects overlap, confirms exactly one eligible active user, fails on sender risk, plans the user's current local date idempotently, and attempts at most one due batch. Do not run `plan:once`, `send:once`, or `exposure:once` alongside the timer.

Expected today:

- planning date is `2026-08-27` in `Asia/Seoul`;
- canonical 16:00 and 18:30 slots are created while both are future;
- each batch contains six reviewed manual/custom senses;
- no batch sends before its due time;
- sender guards continue to enforce current date, 16:00–21:00, and maximum two pings.

## 4. Record Daily Evidence

After interaction:

- reconcile opened events, Review sessions/answers, and `/today`;
- capture planned, sent, opened, reviewed, skipped, failed, carryover, and backlog counts;
- record one or two sentences of user feedback;
- fill the matching M46 local-date row;
- decide continue, pause, lower target, or stop.

All seven local dates must be represented, including time-exhausted, intentionally inactive, or stopped dates.

## 5. Stop Procedure

On any stop trigger:

1. Disable and stop `language-noti-pilot.timer`.
2. Send `/pause` when user opt-out or a product stop condition applies.
3. Confirm the timer is inactive and, when paused, `users.status = paused`.
4. Do not manually invoke a send path.
5. Preserve DB, Telegram, sender-state, and command evidence.
6. Fill M44 and M45 before any recovery decision.

## 6. Timezone And Scheduler Boundary

There is no universal “start of day.” This coordinator is accepted only for one fixed `Asia/Seoul` user. Public/multi-timezone operation still requires general per-user horizon, DST/timezone-change, and downtime policies.

The new decision accepts only the contract in [One-User Pilot Coordinator](./docs/pilot-coordinator.md). See [User-Local Planning and Timezone Policy](./docs/timezone-planning-policy.md) and [M33 Scheduler Readiness Decision](./docs/m33-scheduler-readiness-decision.md).

## Reference

- [MVP Readiness Snapshot](./docs/m38-mvp-readiness-snapshot.md)
- [Verification Gates](./Projects/Telegram%20SRS%20Bot/Verification%20Gates.md)
- [M20 Pilot Readiness Gate](./docs/m20-pilot-readiness-gate.md)
- [M46 Pilot Daily Evidence](./docs/m46-pilot-daily-evidence.md)
- [System Flow and Architecture](./docs/system-flow-and-architecture.md)
