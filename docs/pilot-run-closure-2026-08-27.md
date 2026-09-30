# Pilot Run Closure — 2026-08-27

Status: historical — closed revise; technical continuity passed, M6 product acceptance remains incomplete

This redacted record closes the one-user Asia/Seoul pilot boundary from 2026-08-27 through 2026-09-02. It records aggregate conclusions without Telegram user ids, chat/message ids, database URLs, or raw interaction content.

## Decision

- Post-pilot decision: revise.
- New pilot or public rollout authorized: no.
- Technical conclusion: the fixed one-user coordinator delivered the complete seven-day schedule and shut itself down at the approved boundary.
- Product conclusion: the user reported an overall acceptable experience and very low pressure, but identified two Telegram defects: the read-only action removed the card, and Review left the source meanings visible above the recall prompt.
- M6: incomplete. Runtime completion and final feedback collection passed, but both Telegram UX defects and the historical Review-start target remain unresolved.

The historical M6 implementation target expected Review starts from at least 50% of exposure batches. This run produced 4/26 (15.4%). No document formally retired that target, so this closure retains revise rather than silently changing the gate.

Clarification added 2026-09-28 (does not change this closure's decision): the "50%" denominator is itself undefined across the docs. This closure and the M20 gate use a **per-batch** measure (review sessions ÷ sent batches = 15.4%), while the Event Tracking Spec and `src/pilot/simulation.ts` use a **per-day** measure. The value gates only the simulation `mvpReady` boolean and has no runtime effect. Separately, the two Telegram UX defects noted below are now fixed in code and automated-verified (build clean, 186/186 tests); they still require user-visible acceptance on a real client. See [M6 Remaining Work Context](./m6-remaining-work-context-2026-09-28.md).

## User Feedback — 2026-09-07

- Overall: acceptable.
- Perceived pressure: 1/5.
- Preferred frequency: three notifications per day.
- Read-only UX: negative; pressing the button made the word card disappear.
- Read-only response: preserve the card, remove its action buttons, and show a short recorded confirmation.
- Review response: replace the source exposure card with the hidden-meaning recall prompt instead of sending a new message below it.
- Review-flow finding: the source card remained visible above the new Review message, so its meanings invalidated the pre-reveal recall step.
- Data choice: delete rather than export or extend retention.

## Aggregate Result

| Metric | Result |
| --- | ---: |
| Represented and active dates | 7/7 |
| Planned due batches | 26 |
| Sent batches | 26 |
| Delivery reliability | 100% |
| Exposure items | 84 |
| Opened items | 66/84 (78.6%) |
| Batches with an opened event | 20/26 (76.9%) |
| Review sessions started | 4/26 batches (15.4%) |
| Review sessions completed | 4/4 |
| Review answers | 12/12 session items |
| Failed or skipped boundary batches | 0 |
| Duplicate sends or answers | 0 |
| Allowed-window/local-date violations | 0 |
| Max-pings violation days | 0 |
| Final carryover/backlog | 0/0 |
| Backlog increase days | 0 |

Day 1 used two six-item batches inside 16:00-21:00. Days 2-7 used four three-item batches inside 09:00-21:00. These are policy snapshots for this run, not global scheduling defaults.

## Runtime Closure

- The pilot timer was disabled and inactive after the end boundary.
- Its last observed service result was successful with exit code zero.
- Telegram command/callback polling was stopped and disabled before data deletion on 2026-09-07.
- The final sender-state check reported zero risks.
- Warning-level bot or coordinator journal entries were absent for the run boundary.
- Linger=no did not interrupt this run, but still blocks a claim of logout/reboot-independent future operation.

## Evidence Gaps And Follow-up

- The source-card replacement fix still needs user-visible acceptance.
- The run-local M42 operator matrix and dated stop drill were not completed; automatic end-boundary shutdown does not replace the drill.
- Some accepted preflight Telegram/callback evidence was referenced from earlier packs rather than copied into this run folder.
- User-visible duplicate delivery is supported by database message ids, one-attempt batch rows, and zero sender risk, but daily Telegram screenshots were not collected.
- A future pilot requires a new dated authorization.

## Data Deletion — 2026-09-07

- The sole pilot user row was deleted in one transaction after asserting that exactly one user existed.
- Cascades deleted all user settings, profiles, vocabulary, exposure batches/items/events, Review sessions/items/answers, and daily learning states.
- Post-delete counts for all user-owned tables were zero.
- The shared corpus remained intact and is not pilot-user data.
- Bot polling and the pilot timer are both disabled/inactive, preventing automatic recreation.
- No export or raw backup was created.
- The ignored local evidence tree still exists because it also contains historical and technical records. Deleting that whole tree requires explicit approval of the broader filesystem scope.

## Evidence Integrity

The source evidence remains under ignored local path evidence/mvp-20260827-020502-m6-pilot-20260827.

| Local evidence file | SHA-256 |
| --- | --- |
| 34-active-days.txt | 3d31e69d0dd0ce213e294f97c9ffa378a5c1b7d6b215de8dfed9289fcc38ba1d |
| 35-delivery-reliability.txt | 12d93ed2d1c6c23e1cd8df2befcf34b347c7031975069f326297fd4ceefca136 |
| 36-review-completion.txt | 97f23abf4e155d408a7b577fe7f9d7078815635d547f77158772687e17b4dad5 |
| 37-backlog-trend.txt | 07429f7f908087d7077ce11f11ae1854256e88f21f0a986d36688936045e3174 |
| M46-DAILY-PILOT-LOG.md | 7e75714555a383e409d73a7a4c97270de0bc4507f491f7ef22d609464dbdf616 |
| M46-FINAL-METRICS.md | 3db0b8e6ea875c2bd9c8113b518a5fce6ad0652d243d27258a6a5e173b0ae932 |
| M20-DECISION.md | 8897941ea45f10950379b83c60cb3730c2807d9189747cc72c6e58d48aa01071 |

Recompute a local hash with:

    sha256sum evidence/mvp-20260827-020502-m6-pilot-20260827/<file>

Matching hashes identify the local aggregate evidence used for closure. They do not fill the remaining Review UX acceptance or drill gaps.
