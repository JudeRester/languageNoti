# Next Runtime Steps

Status: post-pilot closure — 2026-08-27 through 2026-09-02 run closed revise

Last verified: 2026-09-03 UTC on Linux/Bash, PostgreSQL 16, live DB aggregates, sender state, and systemd user units

The seven-day one-user run completed at the runtime level. M6 product acceptance remains incomplete because explicit final user feedback is absent and Review started for 4 of 26 sent batches (15.4%), below the historical 50% product target. No new pilot or public rollout is authorized.

Docker remains optional. Use the configured PostgreSQL database through DATABASE_URL and host psql.

## 1. Current Live State

- Pilot boundary: all seven Asia/Seoul dates represented.
- Delivery: 26/26 planned due batches sent; 84 exposure events.
- Interaction: 66 opened items; four completed Review sessions and 12 answers.
- Safety: zero failed/skipped boundary batches, duplicate sends/answers, window violations, max-pings violations, carryover, or backlog.
- Active profile: German target with Korean explanations, revision 3, 12 active custom vocabulary items.
- Pilot coordinator: timer disabled and inactive after the fixed end boundary.
- Telegram polling: active and independent of the pilot scheduler.
- Sender state: zero risks at final verification.
- Host boundary: Linger=no; this did not invalidate the completed run but remains unresolved for future logout/reboot-independent operation.

See [Pilot Run Closure — 2026-08-27](./docs/pilot-run-closure-2026-08-27.md) for the redacted result and evidence hashes.

## 2. Immediate Product Work

1. Collect and record the pilot user qualitative feedback: usefulness, pressure, preferred frequency, and whether optional Review was clear.
2. Resolve the Review-start criterion explicitly. Keep the historical 50% threshold, replace it with a justified metric, or redesign the CTA and run another dated pilot.
3. Decide whether the user should remain active for command/callback use or be paused while no pilot is authorized.
4. Record export, deletion/anonymization, or renewed retention consent before the default raw-data retention boundary around 2026-10-02.
5. Complete a dated operator stop drill before any future unattended pilot.

Until those decisions are recorded, the current M20 outcome is revise and M6 remains incomplete.

## 3. Safe Runtime Checks

These commands are diagnostic and do not plan or send:

    cd languageNoti
    source ./scripts/load-env.sh .env
    git status --short --branch
    pg_isready -d "$PSQL_DATABASE_URL"
    npm run preflight
    ./scripts/check-sender-state.sh --env .env --fail-on-risk
    systemctl --user is-active language-noti-bot.service
    systemctl --user is-enabled language-noti-pilot.timer
    systemctl --user is-active language-noti-pilot.timer

Expected: database ready, preflight pass, sender risk zero, bot active, and pilot timer disabled/inactive.

Do not run plan:once, send:once, exposure:once, or reinstall/re-enable the pilot timer without a new dated authorization.

## 4. Evidence And Decision Boundary

The ignored local evidence folder is:

    evidence/mvp-20260827-020502-m6-pilot-20260827

It contains the completed daily log, final metrics, post-pilot decision, and aggregate M21 files 34-37. The tracked closure contains hashes but no Telegram identifiers.

Evidence gaps retained honestly:

- final qualitative feedback absent;
- run-local M42 matrix incomplete;
- dated stop drill incomplete;
- some preflight Telegram/callback evidence referenced from earlier accepted packs;
- daily Telegram screenshots not collected.

## 5. Future Pilot Gate

A future run requires a new boundary and decision. Before activation:

- define the product hypothesis and success thresholds without conflicting criteria;
- confirm one active user/profile, timezone, vocabulary source, and explanation language;
- decide notification frequency based on this runs declining opens and low Review starts;
- enable linger only if unattended host continuity is required;
- rerun migrations, preflight, build, tests, static audit, sender checks, and the stop drill;
- create a fresh evidence folder and do not mix prior-run metrics;
- preserve the fail-closed, one-due-batch, no-automatic-retry safety contract unless separately redesigned and reviewed.

General multi-user, arbitrary-timezone scheduling remains outside the completed M33 exception.

## References

- [Pilot Run Closure — 2026-08-27](./docs/pilot-run-closure-2026-08-27.md)
- [M6 Pilot Runbook](./docs/m6-pilot-runbook.md)
- [M20 Pilot Readiness Gate](./docs/m20-pilot-readiness-gate.md)
- [M46 Pilot Daily Evidence](./docs/m46-pilot-daily-evidence.md)
- [System Flow and Architecture](./docs/system-flow-and-architecture.md)
- [User-Local Planning and Timezone Policy](./docs/timezone-planning-policy.md)
