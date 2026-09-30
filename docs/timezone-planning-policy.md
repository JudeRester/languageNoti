# User-Local Planning And Timezone Policy

Status: active — user-local planning with a recurring production coordinator

Last reviewed: 2026-10-01 KST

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

## Current Coordinator And Limitations

The production systemd user timer invokes the one-shot planner and sender one minute after each completed run.

- `plan:once` plans the current local date for every active user at the instant it runs.
- Repeated ticks are safe because planning keys are unique and sender claims are atomic.
- It plans only the current local date; future-date preplanning is not implemented.
- It reports time exhaustion and creates no batch when no configured future slot remains.
- There is no user-facing timezone selection or timezone-change workflow yet.
- DST overlap/gap behavior, downtime catch-up, and late-batch expiry are not yet explicit product policies.
- Missed timer ticks are not replayed, and elapsed slots are not moved or burst-sent.

The recurring coordinator supports the current allowlisted users. The remaining policy gaps still block an unrestricted public rollout.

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

## Production Coordinator

The country-agnostic coordinator follows these rules:

1. Run a one-minute global tick after each completed coordinator invocation.
2. Select users whose next local learning date is unplanned and whose local planning horizon is open.
3. Use the same future-slot filter for late ticks; optional next-date preplanning may improve capacity but is not a correctness requirement.
4. Store due instants in UTC while retaining local date/time and policy snapshots.
5. Define late-send expiry and downtime recovery separately; never burst-send or reschedule elapsed slots as catch-up.
6. Define DST gap/overlap resolution and timezone-change effective-date behavior.
7. Cap batches per run, prevent overlapping coordinators, and expose lag, skipped, failed, and stale-lock metrics.
8. Preserve the existing sender's final user-local guards as the last safety boundary.

## Release Boundary

The operator authorized automatic planning and sending for the current allowlisted users on 2026-10-01. This does not by itself approve:

- timezone self-service;
- unrestricted public signup;
- silent timezone inference;
- catch-up or burst delivery after downtime.

Those require separate product policy and runtime evidence.

## Implementation References

- `src/time/local-date.ts`
- `src/scheduler/daily-planner-runner.ts`
- `src/scheduler/planner.ts`
- `src/exposure/prisma-sender-repository.ts`
- `docs/scheduler-readiness-decision.md`
- `docs/pilot-daily-evidence.md`
