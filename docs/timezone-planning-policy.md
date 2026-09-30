# User-Local Planning And Timezone Policy

Status: active — one-user policy validated in the completed pilot; global scheduler design remains pending

Last reviewed: 2026-09-03 UTC

## Decision

There is no product-wide or country-wide “start of day” or fixed planning hour. Learning dates, allowed windows, and canonical notification slots belong to each user.

- Store an IANA timezone such as `Asia/Seoul` or `Europe/Berlin` on the user.
- Derive `learning_date` from the current instant in that timezone.
- Interpret allowed-window times in that timezone and persist actual execution instants in UTC.
- Never infer timezone from country alone. A country may contain several timezones, and Telegram does not provide a reliable timezone.

Target language, explanation language, UI language, country, and timezone are independent fields.

## Current Implemented Guarantees

The current runtime already:

- validates IANA timezone identifiers;
- derives each active user's learning date independently in the planner;
- captures one authoritative planning instant per run;
- excludes canonical slots at or before that instant without moving later slots;
- preserves each remaining slot's local time, UTC instant, sequence, and idempotency identity;
- recomputes planned capacity and carryover from the remaining future slots;
- persists time-exhausted carryover and repairs a missing daily state from exact profile/date/revision batches without overwriting an existing state;
- converts local schedule slots to UTC when batches are created;
- snapshots local time, allowed window, profile revision, and language policy on each batch;
- rechecks user status, current user-local date, current local allowed window, profile revision, and max pings when claiming a batch;
- uses idempotency keys and `FOR UPDATE SKIP LOCKED` to prevent duplicate planning and claims.

A scheduled batch from an earlier user-local date cannot be claimed on a later date. It remains evidence until an operator records a deliberate `skipped` disposition.

## Current Limitations

The one-shot planner is not a global scheduler.

- `plan:once` plans the current local date for every active user at the instant it runs.
- It plans only the current local date; future-date preplanning remains a recurring-coordinator concern.
- It reports time exhaustion and creates no batch when no configured future slot remains.
- There is no user-facing timezone selection or timezone-change workflow yet.
- DST overlap/gap behavior, downtime catch-up, and late-batch expiry are not yet product policies.
- There is no approved general recurring planning or sending coordinator; the fixed-date M33 exception has ended.

These limitations block a public multi-timezone rollout. They were accepted only for the completed fixed-timezone one-user pilot below.

## Historical One-User Pilot Rule

The completed pilot was fixed to `Asia/Seoul`. Day 1 used `16:00-21:00` and two pings; Days 2-7 used `09:00-21:00` and four pings. These are historical per-user snapshots, not defaults or current authorization.

1. Confirm the user is active; use `/resume` only if the user previously opted out with `/pause`.
2. Run `plan:once` at any time while at least one configured slot is strictly later than the captured planning instant.
3. Let the planner discard elapsed slots. Do not move, renumber, compress, or catch up those slots; if none remain, record time exhaustion without creating a batch.
4. Inspect planned local/UTC times and run sender-state diagnostics.
5. Confirm the due-batch count. `send:once` may process up to 10 due batches, so run it only when that count matches the intended sends.
6. Run `send:once` at each intended due slot, not once at an arbitrary server-day boundary.
7. Reconcile Telegram and DB state after every send and record M46 evidence.
8. Stop on any local-date, window, duplicate, pause, ownership, or counter violation.

The seven-day metric window begins on the first local date with a post-M20-GO sent exposure. Pre-gate evidence sends are not pilot days.

## Global Scheduler Target

M33 must define and verify a country-agnostic coordinator before multi-timezone or recurring operation:

1. Run a small global tick, for example every 5-15 minutes.
2. Select users whose next local learning date is unplanned and whose local planning horizon is open.
3. Use the same future-slot filter for late ticks; optional next-date preplanning may improve capacity but is not a correctness requirement.
4. Store due instants in UTC while retaining local date/time and policy snapshots.
5. Define late-send expiry and downtime recovery separately; never burst-send or reschedule elapsed slots as catch-up.
6. Define DST gap/overlap resolution and timezone-change effective-date behavior.
7. Cap batches per run, prevent overlapping coordinators, and expose lag, skipped, failed, and stale-lock metrics.
8. Preserve the existing sender's final user-local guards as the last safety boundary.

## Release Boundary

The prior M20/M33 decisions authorized only their fixed `Asia/Seoul` boundaries, which are now closed. They do not approve:

- timezone self-service;
- multiple pilot timezones;
- automatic planning or sending;
- recurring cron/systemd/worker loops;
- public or multi-user rollout.

Those require an accepted M33 decision and new runtime evidence.

## Implementation References

- `src/time/local-date.ts`
- `src/scheduler/daily-planner-runner.ts`
- `src/scheduler/planner.ts`
- `src/exposure/prisma-sender-repository.ts`
- `docs/scheduler-readiness-decision.md`
- `docs/pilot-daily-evidence.md`
