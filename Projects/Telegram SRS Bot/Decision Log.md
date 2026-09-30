# Decision Log

## 2026-09-03 post-pilot closure

### Decision: close the 2026-08-27 through 2026-09-02 run as technical pass and product revise

The fixed one-user coordinator represented all seven Asia/Seoul dates, sent 26/26 due batches, and recorded zero safety violations before disabling its timer at the boundary. Opened items were 66/84; Review started for 4/26 batches and completed 12/12 answers.

On 2026-09-07 the user reported an acceptable experience and pressure 1/5, preferred three pings/day, and identified two Telegram UX defects: the read-only card disappeared, and Review left source meanings visible. Pilot DB data was deleted and bot services were disabled. Those two UX fixes plus the fail-closed Review card replacement are now code-complete and automated-verified (2026-09-28: build clean, 186/186 tests); M6 remains incomplete because they still need user-visible acceptance on a real client and the historical 50% Review-start target is unresolved (its denominator is itself undefined — per-batch in the M20 gate vs per-day in the Event Tracking Spec and `src/pilot/simulation.ts`; the reported 15.4% is per-batch, and the value only gates the simulation `mvpReady` boolean with no runtime effect). No new pilot, public rollout, or general recurring scheduler is authorized. See [Pilot Run Closure — 2026-08-27](../../docs/pilot-run-closure-2026-08-27.md) and [M6 Remaining Work Context](../../docs/m6-remaining-work-context-2026-09-28.md).

## 2026-08-27 new pilot authorization and narrow M33 acceptance

### Decision: start a separate seven-date run with a fail-closed one-user coordinator

The owner explicitly requested a new pilot. The boundary is 2026-08-27 through 2026-09-02 in the user's `Asia/Seoul` timezone. Historical runs remain excluded.

- Day 1 requires an actual exposure send; planning alone is not representation.
- Exactly one active user and one active profile are allowed.
- The coordinator runs every five minutes, prevents overlap, plans idempotently, and sends at most one due batch per run.
- Sender risk is checked before and after each run.
- The sender still revalidates current user status, local date, allowed window, active profile revision, and max pings.
- Missed timer ticks are not replayed and prior-date batches cannot be claimed.
- Failed or ambiguous outcomes are never automatically retried; any coordinator error stops the timer.
- Host linger is required before unattended seven-day operation.
- Because the sudo password was unavailable at activation, `Linger=no` is explicitly accepted only as attended interim operation while the current user manager remains alive. Unattended continuity is not claimed; any interruption is recorded without catch-up.
- This accepts M33 only for the fixed one-user pilot. Broader recurring scheduling remains no-go.
- Activation commit `55a40c3` passed build, 181/181 tests, static audit, unit verification, runtime-base evidence audit, and independent review.
- The timer is enabled and active; the first run succeeded.
- Two six-item batches are scheduled for 16:00 and 18:30 KST on 2026-08-27; zero exposure events existed at activation.
- Sender risk remains zero.
- Host `Linger=no` remains until the owner completes the sudo command; this is the only known seven-day continuity gap.

## 2026-08-26 polling-only service recovery

### Decision: persist command/callback polling independently from exposure scheduling

Install `language-noti-bot.service` as a systemd user service that runs only the explicit `bot:poll` entrypoint. The unit may restart failed Telegram long polling, but it must not contain a planner, sender, exposure job, or timer.

- The service is enabled and active with zero unexpected restarts.
- The running process uses the current protected `.env` token; credentials are not copied into the unit.
- Build, 176/176 tests, preflight, static audit, and systemd unit verification pass.
- Sender diagnostics report zero risk.
- No exposure batch, daily state, or exposure event was created after the service was first started.
- No Language Noti planner/sender timer exists.
- `Linger=no`: the service survives terminal closure while the user manager lives, but post-logout or pre-login reboot operation is not guaranteed.
- The installer does not enable linger. That remains a separate host-administration decision.
- Polling recovery does not reopen the closed pilot, authorize another send, or accept M33.

## 2026-08-26 restarted-pilot closure

### Decision: close the 2026-08-19 through 2026-08-25 run as incomplete and revise

The guarded 2026-08-19 sequence-2 send passed every due-time check and delivered six German-to-Korean custom senses once. No batch, daily-state, Review, or operator evidence exists for 2026-08-20 through 2026-08-25. Those six dates remain unrepresented; their activity and the polling-process stop time must not be invented retroactively.

- Delivery correctness on the one represented date passed: one batch, six exposure events, zero failed/unrecorded/duplicate/window/max-pings violations.
- Product engagement was not demonstrated: zero opened events, Review sessions, or answers were recorded for the run.
- Only one of seven intended dates is represented, and the M6 minimum of four exposure dates failed.
- Final user feedback is missing, so the M46 completion evidence is incomplete.
- The result is `revise`: do not start another manually monitored run under the same operating arrangement.
- M20's former manual GO is suspended for a new run until polling persistence and either daily operator coverage or an accepted M33 coordinator path are documented and verified.
- Persistent Telegram command/callback polling is infrastructure, not authorization for recurring planning or sending. It may be restored independently while recurring planner/sender jobs remain disabled.

## 2026-08-19 interrupted-pilot closure and restart authorization

### Decision: close the July run as incomplete and start a separately bounded seven-local-date run

The 2026-07-23 run stopped after one represented local date. It is preserved as an incomplete pilot and is not combined with the restarted run's seven-day metrics. After the interruption and restart recommendation were explained, the owner replied `다음 단계 진행` in the operator session; this is the explicit authorization to restart under the same one-user data notice and fixed-`Asia/Seoul` M20 scope.

- A restarted run gets a separate evidence folder and metric boundary.
- Its Day 1 is the first local date with an actual post-restart Telegram exposure send, not merely a planning date.
- On 2026-08-19 at 16:37 KST, the elapsed 16:00 slot was discarded and only canonical sequence 2 at 18:30 was planned: six `de -> ko` custom senses and six carryover, with no catch-up.
- Before planning, PostgreSQL, six migrations, preflight, the running bot token, Telegram bot identity, active user/profile settings, and sender state were rechecked. Build, 176/176 tests, and the static contract audit also passed on commit `b43983a`.
- Sending remains a separate due-time decision. The planning row does not make 2026-08-19 Day 1 and does not authorize an early send.
- Recurring scheduling, automatic retry, multi-timezone rollout, and unreviewed corpus display remain out of scope.

The July evidence remains historical. Restart metrics must use the new run boundary and must not count the 2026-07-22 qualification activity or 2026-07-23 incomplete-run activity.

## 2026-07-23 future-slot planning supersession

### Decision: the allowed-window start is not a planning cutoff

This decision supersedes only the earlier requirement to finish planning before the first user-local slot and to treat a later run as an inactive date.

- Each user owns a configurable IANA timezone and same-day allowed window. `09:00-21:00` is the product default and a former pilot snapshot, not a global planning hour; the completed pilot used `16:00-21:00` on Day 1 and `09:00-21:00` on Days 2-7.
- One planning run captures one UTC planning instant.
- The planner builds the canonical configured slots and excludes every slot at or before that instant.
- Remaining future slots keep their original local/UTC time, sequence, and idempotency identity. The planner does not move, renumber, compress, or catch up elapsed slots.
- Capacity and carryover are recalculated from the remaining future slots.
- If no future configured slot remains, the date is time-exhausted and no batch is created.
- `/pause` and `/resume` remain persistent notification opt-out/opt-in controls, not daily scheduling steps.
- Recurring coordination, public multi-timezone operation, DST/timezone changes, and late sender execution remain pending under M33.

## 2026-07-23 scoped M20 GO and user-local planning decision

### Decision: authorize one fixed-timezone manual pilot; do not claim global scheduler readiness

After a clean same-commit real Telegram plan/send/exposure/callback run, DB reconciliation, pause-guard check, and review-only audit, M42 is Yellow with no immediate no-go item. The owner accepted the documented cautions and authorized M20 GO for one Telegram user over seven `Asia/Seoul` local dates.

- The 2026-07-22 send is gate evidence, not pilot Day 1.
- At this decision point the user remained paused pending a deliberate start; Day 1 later started on 2026-07-23 KST.
- At this decision point planning was required before the first allowed user-local slot. The future-slot planning decision above superseded that cutoff rule before Day 1 execution.
- Sending remains explicit at each intended due slot; recurring scheduling remains no-go under M33.
- The undelivered prior-date batch had attempt count 0, no Telegram id, and no events. After a verified backup it was preserved as `skipped(expired_learning_date)`; sender-state risk returned to zero.
- Country is not a scheduling key. User IANA timezone, local date/window, and UTC execution instants are separate concerns.
- Public, multi-user, multi-timezone, DST/timezone-change, and recurring-coordinator readiness remain pending.

The operational contract is documented in `docs/timezone-planning-policy.md` and `NEXT-RUNTIME-STEPS.md`.

## 2026-07-20 multilingual learning rollout

### Decision: deploy the additive profile schema and keep the real pilot paused

D-01 through D-08 were implemented and deployed after a verified backup, isolated restore rehearsal, disposable learning-data reset, migration rehearsal, and previous-code rollback preflight.

- The real user and notification settings were preserved exactly; learning rows were reset.
- The live database has six applied migrations and zero unresolved migrations.
- The German-Korean release is `shadow`, contains no reviewed Korean glosses, and cannot create user vocabulary automatically.
- A synthetic one-user live-DB canary passed without external Telegram delivery and cleaned up its rows.
- The real user remains paused. `de -> ko` is scheduled for 2026-07-21, English fallback is off, and no vocabulary was auto-added.
- M20 remains no-go until same-commit real Telegram evidence and explicit resume authorization exist.

Evidence is summarized in `docs/multilingual-rollout-2026-07-20.md`.

## 2026-07-20 multilingual learning and corpus decision

### Decision: separate language settings and learn at sense level

The owner accepted D-01 through D-08 from the multilingual learning and corpus meeting.

- A user may store multiple learning profiles, but only one profile is active at a time.
- UI language, target language, and explanation language are separate settings.
- Corpus-backed learning items represent one sense. Manual entries are custom senses.
- English gloss fallback requires explicit user opt-in and the actual display language is snapshotted.
- Disposable vocabulary, batch, exposure, review, and daily-state test data may be reset before the migration instead of inferring legacy languages. The user account and notification settings remain. The reset was executed on 2026-07-20 after backup creation; a restore rehearsal and exact preserved-row hash comparison passed.
- A learning-language switch applies on the next user-local learning date by default.
- The German canary starts with manual additions and a reviewed German-Korean seed. Unreviewed machine translation is not automatically displayed.
- MERLIN CEFR remains text-scoped and is not presented as German word or sense CEFR.
- Review must collect recall responses before revealing the meaning. The legacy post-reveal `known` answer is not mastery evidence.

New corpus collections use the v2 record, source-manifest, release-manifest, and collection-policy contracts documented in `docs/corpus-dataset-standard.md`. Existing pilot-v1 artifacts remain immutable legacy inputs.

## 2026-07-17 M20 no-go decision

### Decision: keep the pilot user paused until same-commit manifest provenance passes

Gates A-G, M18, M21, consent, and the timed stop drill pass. The consolidated `pre-m42` and `pre-m20` audits still have three required failures: the current manifest lacks plan/send/exposure steps, `includeSend`, and `includeExposureOnce`.

Earlier clean-run artifacts are linked as `REFERENCE ONLY`. They preserve lineage but are not presented as current-commit execution. M42 is therefore Red and M20 is no-go. The user remains paused, polling and recurring scheduling are off, and the pending batch remains unsent.

## 2026-07-17 sender policy snapshot decision

### Decision: preserve planning policy on each exposure batch

Current user settings are mutable. Comparing historical sent batches with later settings can incorrectly report a valid sandbox send as out-of-window or above max pings.

New batches store the planned allowed-window start/end and max-pings/day. Sender diagnostics use current settings for unsent rows and the stored snapshot for sent rows. Legacy sent rows without a snapshot are listed for operator review instead of being evaluated against unrelated current settings.

The sender claim also rechecks the current sent count against current max-pings/day before claiming a due batch.

## 2026-07-17 sender claim and Telegram error visibility decision

### Decision: revalidate local date and allowed window when claiming a batch

Planning-time slot validation is not enough after downtime or an operator delay. A due scheduled batch can be older than the user's current local day or can become due after the configured window has closed.

The sender claim now joins current user settings and only claims a batch when:

- the user is active
- the batch is due
- the batch learning date equals the user's current local date
- the user's current local time is within the current allowed window

Stale scheduled rows remain unclaimed for operator inspection. The sender does not automatically reschedule or discard them.

Telegram update errors are also handled explicitly. The bot logs a sanitized update failure, attempts a generic user-visible error reply, and records an unexpected polling shutdown through a nonzero process exit code.

## 2026-07-17 Node Telegram network decision

### Decision: disable Node automatic network-family selection in application composition

The validated Ubuntu host resolves Telegram to IPv4 and IPv6, but has no usable IPv6 route. Node.js 22 automatic family selection timed out before grammY could consume updates, while curl, OpenSSL, and Node with autoselection disabled connected successfully.

`createApp` now calls `setDefaultAutoSelectFamily(false)` before creating Telegram and Prisma services. This covers polling and sender jobs without a shell-specific `NODE_OPTIONS` requirement.

Evidence:

- Telegram `getWebhookInfo` showed 15 pending updates while the original poller consumed none.
- Node `fetch` failed with IPv4 `ETIMEDOUT` and IPv6 `ENETUNREACH`.
- Node with family autoselection disabled reached `getMe` successfully.
- the restarted bot consumed all pending updates and persisted the expected Gate B rows.

## 2026-07-16 Linux runtime decision

### Decision: make Linux/Bash the canonical operator environment

This decision supersedes the earlier preference for a Docker Compose-first local runtime.

- Linux, validated on Ubuntu 24.04 LTS, is the development and operator baseline.
- Bash 5+ is the canonical shell for diagnostics, evidence capture, sender-state checks, and audits.
- PostgreSQL 16 remains required and is selected through `DATABASE_URL`.
- Host `psql` is required for sender and M21 evidence queries.
- Docker Compose remains available only as an optional way to provide local PostgreSQL.
- Missing Docker or PowerShell is not a readiness blocker.

Reason:

The application and Prisma depend on PostgreSQL connectivity, not on a container runtime. A provider-neutral `DATABASE_URL` path supports host, remote, and Compose databases while matching the Linux CI environment and removing an unnecessary operator dependency.

Canonical instructions are `README.md`, `NEXT-RUNTIME-STEPS.md`, and `docs/linux-runtime-standard.md`.

## 2026-06-12 readable addendum

### Decision: keep the MVP stack as Node.js + TypeScript + grammY + Prisma + PostgreSQL

The stack is kept because the v0.1 risk is delivery correctness, persistence, and pilot evidence rather than UI breadth.

- Node.js + TypeScript fits Telegram command/callback I/O, scheduled jobs, and typed planner/review/carryover contracts.
- grammY is a small Telegram-first framework with direct command and inline callback support.
- PostgreSQL gives the MVP real unique constraints, date handling, idempotency keys, and queryable pilot metrics.
- Prisma makes the state model reviewable through schema and migrations while keeping service code behind repository interfaces.
- Vitest gives quick unit coverage for planner, sender, settings, review, and carryover behavior without requiring live Telegram.
- Docker Compose PostgreSQL was initially preferred for repeatable smoke evidence; the 2026-07-16 decision above supersedes this with provider-neutral PostgreSQL and optional Docker.

### Decision: keep the scheduler trigger unresolved

The scheduler trigger is intentionally not locked yet. `node-cron` remains a candidate, but the required MVP boundary is the database-backed claim/send/record path. Once that path is proven, the trigger can be replaced without changing the product contract.

### Alternatives considered

- Python + python-telegram-bot: viable, but weaker fit for the current TypeScript repository contracts and existing implementation.
- SQLite: simpler setup, but weaker evidence for concurrent claim behavior, migration parity, and pilot SQL analysis.
- Web framework first: deferred because Telegram is the first product surface.
- AI-first generation: deferred because v0.1 must prove the notification learning loop before adding content generation cost and QA risk.

### Evidence caveat — resolved 2026-07-16

The original environment caveat is resolved for Node.js, npm, PostgreSQL, `psql`, migration, preflight, build, tests, and Telegram sandbox command/send/callback proof. Pilot-readiness controls and the 7-day pilot remain pending. Docker is optional.

## 2026-06-12 scheduler readiness addendum

### Decision: keep recurring scheduling disabled for the 1-user pilot by default

Manual `plan:once` and `send:once` remain the pilot operation path until M33 scheduler readiness is accepted with runtime evidence.

Reason:

- The sender can atomically claim due batches and record sent/failed outcomes.
- The sender does not yet automatically retry failed batches.
- The sender does not yet recover stale `sending` locks.
- A missed exposure is safer for the pilot than an accidental duplicate Telegram notification.

Recurring trigger selection remains deferred until the DB-backed `claim -> send -> record` path is proven and the operator accepts the remaining retry/stale-lock policy.

## 2026-06-12

### 결정: AI는 v0.1 범위에서 제외한다

AI는 나중에 더 생각한다.
현재는 알림 기반 학습 루프, Exposure, Review, carryover 정책을 먼저 진행한다.

### 결정: Exposure와 Review를 분리한다

Exposure는 읽기/노출 중심이다.
Review는 사용자가 명시적으로 시작한 평가 세션이다.

반응시간은 Review에서만 측정한다.

### 결정: MVP 기본 기술 스택은 Node.js + TypeScript + grammY + Prisma + PostgreSQL로 둔다

선택 기준은 빠른 Telegram bot 구현, 타입 기반 도메인 모델 고정, 중복 발송 방지, 이벤트/상태 로그 분석 가능성이다.

- Node.js + TypeScript: Telegram callback, scheduler, DB I/O 중심 앱을 빠르게 만들 수 있고, planner/review/carryover 계약을 타입으로 고정하기 쉽다.
- grammY: Telegram Bot API callback button과 command router 구현이 가볍고 TypeScript 지원이 좋다.
- Prisma: `users`, `vocabulary_items`, `exposure_batches`, `review_sessions`, `daily_learning_states` 같은 관계형 schema contract를 코드와 migration으로 관리하기 쉽다.
- PostgreSQL: idempotency key, unique constraint, 상태 전이, pilot metric 집계처럼 MVP 검증에 필요한 신뢰성/분석성을 제공한다.
- Vitest: planner, sender idempotency, review callback, carryover priority 같은 순수 도메인 로직을 빠르게 검증한다.

단, scheduler trigger는 아직 확정하지 않는다.
`node-cron`은 후보지만 현재 package dependency에는 넣지 않았다.
MVP에서는 trigger 자체보다 DB 기반 due batch claim, idempotency, retry 기록을 먼저 검증한다.

### 결정: 메시지 1회당 단어는 최대 8개

대량 노출 시에도 한 메시지가 너무 길어지면 이탈 가능성이 커진다.

### 결정: AI는 약한 항목 예문 생성부터 사용한다

문제 생성보다 비용과 품질 리스크가 낮고, 사용자 체감 가치가 높다.

### 보류: N/day 상한

현재는 소프트캡이 적절해 보인다.
하드캡은 실제 사용 데이터 이후 판단한다.

### 보류 해제: Exposure 발송 횟수 및 슬롯 기본값

당시 후보는 하루 1~3회였다.
현재 v0.1 기본값은 Max pings/day 2이며, 허용 시간대 안에서 슬롯을 계산한다.
랜덤 오프셋은 채택하지 않았고, 결정적인 정규 슬롯을 사용한다.

### 결정 갱신 (2026-09-29): 지터(랜덤 오프셋) 재도입 — opt-in, 기본 off

이전 결정("랜덤 오프셋 미채택")을 갱신한다. 발송 시각의 예측 가능성을 낮추기 위해
슬롯별 랜덤 오프셋(지터)을 다시 도입하되, 다음 제약을 지킨다.

- `EXPOSURE_JITTER_MINUTES` 환경변수로 제어하며 **기본값은 0(off)** 이다. 0이면
  기존 결정론적 정규 슬롯과 **완전히 동일**하게 동작한다(기존 테스트/행동 불변).
- 값이 > 0이면 각 슬롯을 `[-jitter, +jitter]` 분 범위에서 이동시키되,
  **허용 시간대(window)를 벗어나지 않고, 이웃 슬롯을 넘지 않도록 clamp**한다.
  슬롯 순서와 최소 간격 하한이 보존된다.
- 랜덤 소스는 주입 가능(`random: () => number`)하여 테스트에서 결정론적으로 검증한다.
  기본은 `Math.random`.
- 구현: `src/scheduler/planner.ts`의 `calculateScheduledTimes`/`planExposureBatches`,
  `src/scheduler/daily-planner-runner.ts`, `src/config/env.ts`. 검증 테스트는
  `tests/scheduler/planner.test.ts`, `tests/config/env.test.ts`.

### 보류: Review 세션 기본값

강제 Review는 Anki 피로를 재현할 수 있다.
현재 결정은 Exposure CTA에서 사용자가 명시적으로 시작하는 3문항 Review다.

### 보류: Carryover backlog 상한

현재 추천안은 오늘 목표의 2배까지 적극 이월하고, 초과분은 backlog로 분리하는 방식이다.
