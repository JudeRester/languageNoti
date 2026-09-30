# M6 Remaining Work — Detailed Context (2026-09-28)

Status: active — context/reference; not a decision record

한국어 버전: [m6-remaining-work-context-2026-09-28.ko.md](./m6-remaining-work-context-2026-09-28.ko.md)

## Why This Document Exists

The two Telegram UX fixes and the fail-closed Review card replacement (immediate
product work items 1-3 in [Next Runtime Steps](../NEXT-RUNTIME-STEPS.md)) are
**code-complete and automated-verified** as of 2026-09-28:

- `npm run build` (`tsc --noEmit`) passes with no type errors.
- `npm test` (`vitest run`) passes 186/186 across 33 files, matching the 2026-09-07
  baseline recorded in the readiness snapshot.
- The behavior is pinned by unit tests in
  `tests/exposure/callback-handler.test.ts`, `tests/bot/grammy-bot.test.ts`, and
  `tests/review/callback-handler.test.ts`.

What automated tests cannot supply is **user-visible acceptance** on a real Telegram
client and the **product-level decisions** that were never resolved. Those are items
4, 5, and 6. This document gives the full context needed to act on them without
re-deriving the history.

Nothing here authorizes a new send, a new pilot, timer reactivation, or destructive
filesystem changes. Items 4-6 are decisions and procedures, not code edits.

---

## Item 4 — Resolve The Review-Start Success Criterion

### What is blocked

The historical M6 implementation target expected Review to start from **at least 50%
of exposure batches**. The completed 2026-08-27–09-02 run produced **4/26 batches
(15.4%)**. No document ever formally retired or replaced that target, so the
post-pilot decision stays `revise` and M6 stays incomplete purely on this metric even
if every UX fix is accepted.

Source of the 50% figure: recorded in
[Pilot Run Closure — 2026-08-27](./pilot-run-closure-2026-08-27.md) ("The historical
M6 implementation target expected Review starts from at least 50% of exposure
batches. This run produced 4/26 (15.4%). No document formally retired that target, so
this closure retains revise rather than silently changing the gate.").

### What "50%" actually counts is itself undefined (denominator conflict)

The 50% target is a **single number with two conflicting denominators** across the
docs, and the source gate never pinned which one applies:

- `Projects/Telegram SRS Bot/M6 Implementation Log.md` states the gate only as
  "Review start rate >= 50%". Its Metric list names "Review Start Rate" but does not
  define the denominator.
- `docs/pilot-readiness-gate.md` defines it **per batch**:
  "Review start rate: review sessions divided by sent exposure batches." This is the
  definition that produced **4/26 = 15.4%**, and every status doc quotes that number.
- `Projects/Telegram SRS Bot/Event Tracking Spec.md` defines "Review Start Rate"
  **per day**: "Exposure를 받은 날 중 사용자가 Review를 시작한 비율" (the share of
  *days* with at least one exposure on which the user started a Review).

These are not the same measure. Per batch, 4 starts across 26 sent batches is 15.4%.
Per day, 4 starts across 7 exposure days could be as high as roughly 4/7 ≈ 57% if the
starts fell on four distinct days. So the same word "50%" can describe two very
different targets, and 15.4% vs a day-based rate are not comparable.

Therefore item 4 must first fix **the denominator** ("50% of what?") before deciding
whether to keep, replace, or redesign the threshold. Resolving the number without
resolving its definition would leave the documented conflict in place.

### Code-level facts (verified 2026-09-28)

Reading the source settles two things the prose docs left implicit:

- **The 50% value has zero effect on runtime product behavior.** A source search finds
  `reviewStartRate` only in `src/pilot/simulation.ts`; it never appears in the planner,
  sender, exposure/Review callback handlers, notification frequency, or card content.
  Its only use is one boolean:

  ```ts
  metrics.mvpReady =
    metrics.dailyExposureDeliveryRate >= 0.95 &&
    metrics.activeDays >= 5 &&
    metrics.reviewStartRate >= 0.5 &&   // the only 50% usage
    metrics.carryoverStable &&
    allowedWindowViolations === 0 &&
    maxPingsViolations === 0 &&
    duplicateSendViolations === 0;
  ```

  So 50% is a **success/readiness gate (a pass mark)**, not a product parameter.
  Changing it to any other value would not change how the bot notifies, exposes, or
  offers Review; it would only flip the `mvpReady` verdict. The user experience is
  identical whether Review starts are high or low.

- **The code's own definition is per day, not per batch.** In `calculatePilotMetrics`,
  `reviewStartRate = totalReviewedDays / days.length` (days with a Review ÷ total
  days) — the Event Tracking Spec per-day definition. Yet the closed pilot reported
  the per-batch number (4/26 = 15.4%) from the M20 gate definition. This is the
  denominator conflict as **code-level evidence**: the simulation gate and the pilot
  report do not measure the same thing, so comparing 15.4% against the code's
  `>= 0.5` gate is itself apples-to-oranges.

### Why it is genuinely ambiguous

The product intent is **optional, low-pressure** Review. Final feedback confirmed the
design goal was met on the pressure axis: pressure 1/5, "acceptable overall", and a
preference for three pings/day. A 50%-of-batches Review-start floor is in tension with
an explicitly optional-Review product: forcing the metric up usually means adding
pressure, which contradicts the accepted low-pressure result.

There is also a confound in this run's number: the source-card meaning-leak defect
made the pre-reveal recall invalid, and the disappearing read-only card discouraged
interaction. So 15.4% was measured on a UX that has since been changed in code. The
old rate does not cleanly predict the rate under the fixed UX.

### The resolution (fix the definition first, then pick a threshold)

**Step 0 — pin the denominator.** Decide and record whether Review start rate is
measured per sent batch (M20 gate) or per exposure day (Event Tracking Spec), then
make every doc use that one definition. Without this, any threshold number is
ambiguous.

Then choose one threshold (record it):

1. **Keep 50%.** Only valid if the product is being repositioned toward active daily
   review. Requires accepting more notification pressure or a stronger CTA, which
   conflicts with the 1/5 pressure result and the three-pings/day preference. Lowest
   evidence support today.
2. **Replace it with a justified optional-review metric.** Define success on axes that
   match "optional, low-pressure": e.g. open rate (this run: 66/84 = 78.6% items,
   20/26 = 76.9% batches), Review completion rate once started (this run: 4/4 = 100%),
   answer completion (12/12), and a *floor* rather than a target for Review starts.
   This is the best-supported option but requires writing the new threshold and its
   rationale before the next run.
3. **Redesign the CTA before another pilot.** Treat 15.4% as untrustworthy because it
   was measured on the defective UX, ship the already-implemented card fixes, and set
   the criterion only after a fresh measurement. Requires a bridge decision: either a
   provisional threshold for the next run or an explicit "measure-first" gate.

### Decision requirements

- The criterion must not conflict with other recorded criteria (the M42/M20 matrices
  and the readiness snapshot all cite "conflicting criteria" as a future-pilot
  blocker). Whatever is chosen must be written into the milestone/gate docs so no two
  documents disagree.
- A future pilot gate in Next Runtime Steps already requires "define the product
  hypothesis and success thresholds without conflicting criteria." Item 4 is the act
  of satisfying that requirement.

### Where to record the outcome

- `Projects/Telegram SRS Bot/Event Tracking Spec.md` and
  `docs/pilot-readiness-gate.md` (align the two on one Review-start-rate
  denominator; this is Step 0).
- `Projects/Telegram SRS Bot/MVP Milestones.md` (M6 completion criteria).
- `Projects/Telegram SRS Bot/Verification Gates.md` (Gate H product thresholds).
- `Projects/Telegram SRS Bot/Decision Log.md` (dated decision entry).
- `docs/pilot-run-closure-2026-08-27.md` note that the historical target was formally
  resolved (retired/replaced/kept) on the decision date.

### Inputs to reuse (from the completed run)

| Metric | Result |
| --- | ---: |
| Opened items | 66/84 (78.6%) |
| Batches with an opened event | 20/26 (76.9%) |
| Review sessions started | 4/26 batches (15.4%) |
| Review sessions completed | 4/4 (100%) |
| Review answers | 12/12 |
| Perceived pressure | 1/5 |
| Preferred frequency | 3 pings/day |

---

## Item 5 — Approve Deletion Scope For The Ignored Evidence Tree

### What is blocked

The pilot **database** data was already deleted on 2026-09-07 (single-transaction
user-row delete with verified zero post-delete counts; see the closure "Data
Deletion" section). What remains undeleted is the **ignored local evidence tree** on
disk:

```
evidence/mvp-20260827-020502-m6-pilot-20260827
```

Deleting that whole tree needs **explicit approval of the broader filesystem scope**
because the `evidence/` tree also holds historical and technical records from earlier
runs, not only this pilot's files.

### Why it was deliberately left pending

- The closure record intentionally preserved the tree because it "also contains
  historical and technical records" (closure "Data Deletion" section).
- The tree backs the **evidence-integrity hashes** in the closure. Those SHA-256
  values identify the aggregate files used to close the run:

  | Local evidence file | SHA-256 |
  | --- | --- |
  | 34-active-days.txt | 3d31e69d0dd0ce213e294f97c9ffa378a5c1b7d6b215de8dfed9289fcc38ba1d |
  | 35-delivery-reliability.txt | 12d93ed2d1c6c23e1cd8df2befcf34b347c7031975069f326297fd4ceefca136 |
  | 36-review-completion.txt | 97f23abf4e155d408a7b577fe7f9d7078815635d547f77158772687e17b4dad5 |
  | 37-backlog-trend.txt | 07429f7f908087d7077ce11f11ae1854256e88f21f0a986d36688936045e3174 |
  | M46-DAILY-PILOT-LOG.md | 7e75714555a383e409d73a7a4c97270de0bc4507f491f7ef22d609464dbdf616 |
  | M46-FINAL-METRICS.md | 3db0b8e6ea875c2bd9c8113b518a5fce6ad0652d243d27258a6a5e173b0ae932 |
  | M20-DECISION.md | 8897941ea45f10950379b83c60cb3730c2807d9189747cc72c6e58d48aa01071 |

  Deleting the files makes those hashes unverifiable. That is acceptable only as a
  deliberate, approved choice.

### The decision to make

Choose one, then record it dated:

1. **Delete only this pilot's subfolder** (`.../mvp-20260827-020502-m6-pilot-20260827`),
   leaving other historical evidence intact. Narrowest scope; still loses this run's
   local hash verifiability.
2. **Delete the whole ignored `evidence/` tree.** Broadest scope; requires explicit
   sign-off that no historical/technical record in the tree is still needed.
3. **Retain the tree.** No deletion; the "purge approval pending" item is closed by
   choosing retention instead. This keeps hash verifiability and historical records.

### Safety notes

- `evidence/` is git-ignored (never committed), so deletion does not touch version
  history — but it is also **irreversible** on disk with no export/backup (the closure
  explicitly created no export or raw backup).
- This is a destructive, hard-to-reverse filesystem action. It must not be executed
  without the explicit scope choice above being recorded first.
- Bot polling is active but only serves commands and callbacks; the pilot timer remains
  disabled/inactive and no planner/sender timer is installed, so no process writes to or
  recreates the evidence tree.

### Where to record the outcome

- `docs/pilot-run-closure-2026-08-27.md` "Data Deletion" / "Evidence Integrity"
  sections (state the chosen scope and date; if deleted, note that local hash
  verification is intentionally no longer possible).
- `Projects/Telegram SRS Bot/Decision Log.md` (dated entry).
- `NEXT-RUNTIME-STEPS.md` section 4 (remove the "purge approval pending" gap once
  resolved).

---

## Item 6 — Complete A Dated Operator Stop Drill

### What is blocked

Before any **future unattended pilot**, a dated operator stop drill must be completed.
The completed run relied on the coordinator's automatic end-boundary shutdown, which
**does not replace the drill** (closure "Evidence Gaps And Follow-up": "automatic
end-boundary shutdown does not replace the drill").

### Current state of the drill

- The stop-drill procedure and pass/fail criteria already exist in
  [M44 Operator Stop Drill](./operator-stop-drill.md).
- A prior full drill passed in **~29 seconds** (well under the 10-minute bar), with the
  user paused, polling stopped, sender risk 0, and the pending batch left unlocked and
  unsent. Evidence:
  `evidence/mvp-20260717-142442-m21-reconciliation/STOP-DRILL.md`.
- The readiness snapshot records the current stop record as "a dated dry review plus
  pause-guard proof; the complete process-stop timing comes from the earlier
  29-second drill." So the most recent artifact is a dry review, not a fresh dated
  live drill for the next run's conditions.

### Why a new drill is required rather than reusing the old one

- The 29-second drill predates the completed pilot and the 2026-09-07 UX code
  revision. A future unattended run introduces new conditions (notably the `Linger=no`
  boundary — the host is not yet proven to run independent of logout/reboot).
- The stop drill must be re-run **whenever a stop trigger occurs during a pilot** and
  as a dry review **before the first send** of a new run (M44 "When To Run").

### What "done" looks like (from M44 pass criteria)

All must be true, with dated evidence in a fresh evidence folder:

- total elapsed time <= 10 minutes;
- pilot user status confirmed paused in DB;
- bot process stopped or known not running;
- no new send after the stop without a new M20 decision;
- evidence preserved (`STOP-DRILL.md`, `/pause` screenshot or redacted log, DB paused
  snapshot, operator note, sender diagnostic if a send risk triggered the drill).

### Dependency and ordering note

- A live drill sends `/pause` from a real Telegram account and inspects DB state. It
  therefore requires a live bot/DB context, which is currently disabled. Re-enabling
  polling for a drill is itself part of preparing a future run and needs a new dated
  authorization — do not enable it as a side effect.
- Item 6 is naturally done as part of the "future pilot gate" preparation in
  `NEXT-RUNTIME-STEPS.md` section 5, alongside the linger decision, not in isolation.

### Where to record the outcome

- Fill the "Timer Record" and "Required Evidence" blocks in
  [M44 Operator Stop Drill](./operator-stop-drill.md) for the dated run.
- `Projects/Telegram SRS Bot/M44 Implementation Log.md` (if a log update is warranted).
- `docs/mvp-readiness-snapshot.md` "Pending" list (remove the stop-drill item once
  a fresh dated drill passes).

---

## Summary Table

| Item | Type | Blocked on | Not blocked by |
| --- | --- | --- | --- |
| 4 Review-start criterion | Product decision | Pinning the denominator, then a non-conflicting threshold | Code (UX fixes done) |
| 5 Evidence-tree deletion | Destructive-action approval | Explicit filesystem scope choice, recorded dated | DB data (already deleted) |
| 6 Dated stop drill | Operator procedure | A fresh dated live drill for the next run's conditions | Procedure text (M44 exists) |

None of items 4-6 is a code change. Items 1-3 (the code) are complete and green at
186/186 as of 2026-09-28. The remaining path to M6 acceptance is: verify the UX fixes
on a real client, decide item 4, decide item 5, and perform item 6 as part of a new
dated pilot authorization.

## References

- [Next Runtime Steps](../NEXT-RUNTIME-STEPS.md)
- [Pilot Run Closure — 2026-08-27](./pilot-run-closure-2026-08-27.md)
- [MVP Readiness Snapshot](./mvp-readiness-snapshot.md)
- [M44 Operator Stop Drill](./operator-stop-drill.md)
- [M42 Pre-M20 Operator Decision Matrix](./operator-decision-matrix.md)
- [Verification Gates](../Projects/Telegram%20SRS%20Bot/Verification%20Gates.md)
- [MVP Milestones](../Projects/Telegram%20SRS%20Bot/MVP%20Milestones.md)
