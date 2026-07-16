# MVP Milestones

Status: active

## Current Runtime Override

The canonical environment is Linux with Bash 5+. PostgreSQL 16 and host `psql` are required through `DATABASE_URL`; Docker Compose is optional. M23-M86 notes below that mention PowerShell or Docker fallback commands are historical implementation records and are superseded by `docs/linux-runtime-standard.md` and `NEXT-RUNTIME-STEPS.md`.

## 목표

MVP는 다음 루프를 실제로 동작시키는 것이다.

```text
단어 등록 -> Exposure 계획 -> Exposure 발송 -> 선택적 Review -> 기록 -> Carryover/Backlog -> 다음 계획
```

## 원칙

- 각 마일스톤은 실행 가능한 코드 산출물을 가진다.
- 각 마일스톤은 검증 게이트를 통과해야 완료로 본다.
- 멀티에이전트 작업은 파일/책임 영역을 분리해서 진행한다.
- 통합자는 중복 발송, 날짜 경계, callback/session 상태를 특히 확인한다.

## M0. Foundation

목표:

프로젝트 뼈대, DB 모델, 시간/중복 처리 기준을 먼저 잠근다.

산출물:

- Node.js + TypeScript 프로젝트
- grammY 봇 엔트리포인트
- Prisma + PostgreSQL 연결
- 환경 변수 템플릿
- timezone/date helper
- logging 기본 구조
- Telegram send wrapper
- Prisma schema 초안

완료 기준:

- 앱이 로컬에서 실행된다.
- bot health check 또는 /start skeleton이 응답한다.
- Prisma migration을 실행할 수 있다.
- 날짜 helper가 사용자 timezone 기준 local date를 계산한다.
- idempotency key 생성 규칙이 문서화되어 있다.

의존성:

- 없음

## M1. User and Vocabulary Loop

목표:

사용자가 봇을 시작하고 단어를 추가/조회할 수 있다.

산출물:

- /start
- /help
- 기본 user_settings 생성
- /add
- /list
- /today skeleton
- /pause
- /resume
- 중복 단어 방지
- 단어 archived 처리 초안

완료 기준:

- 새 사용자가 /start 시 user와 settings를 가진다.
- 같은 사용자가 같은 term을 중복 등록할 수 없다.
- /list에서 active 단어만 보인다.
- /today는 최소한 오늘 목표/단어 수를 보여준다.
- /pause와 /resume은 user status를 바꾼다.

의존성:

- M0

## M2. Schedule Planner

목표:

실제 발송 전에 오늘 보낼 batch 계획을 DB에 만든다.

산출물:

- learning_date 계산
- batch size 계산
- 허용 시간대 슬롯 계산
- exposure_batches 생성
- planner dry-run
- 중복 planner 실행 방지

완료 기준:

- N/day 10, max pings 2, window 09:00~21:00 기준으로 5개 단어 batch 2개가 생성된다.
- 같은 날짜 planner를 두 번 실행해도 중복 batch가 생기지 않는다.
- 단어가 부족하면 가능한 만큼만 계획된다.
- 자정을 넘는 window는 v0.1에서 거부된다.

의존성:

- M1

## M3. Exposure Sender

목표:

due batch를 텔레그램으로 발송하고 발송 결과를 기록한다.

산출물:

- node-cron trigger
- due batch 조회
- DB lock 또는 atomic status transition
- Telegram send wrapper 사용
- exposure_events 기록
- failure/retry 기록
- pause 상태 반영

완료 기준:

- 같은 batch는 두 번 처리되어도 한 번만 sent 된다.
- 발송 성공 시 telegram_message_id가 저장된다.
- 실패 시 attempt_count와 last_error가 저장된다.
- pause 사용자는 발송하지 않는다.
- Exposure 메시지는 UX guide의 가벼운 톤을 따른다.

의존성:

- M2

## M4. Review Session

목표:

사용자가 원할 때만 짧은 Review를 시작하고 결과를 기록한다.

산출물:

- /review
- Exposure callback에서 Review 시작
- review_sessions DB 상태 저장
- review_answers 기록
- hint/result callback 처리
- response_time_ms 측정
- 오래된/중복 callback 처리

완료 기준:

- 기본 5개 문항으로 Review가 시작된다.
- 반응시간은 Review에서만 기록된다.
- 같은 버튼을 여러 번 눌러도 답변은 한 번만 기록된다.
- completed/expired session callback은 안전하게 무시된다.
- "알고 있음/헷갈림/모름" 결과가 저장된다.

의존성:

- M3

### M4 Current Alignment Override

The current MVP does not expose a standalone `/review` command.

Review starts from the exposure CTA:

- `ex:r:<batchId>` starts or resumes an exposure-sourced review session.
- The exposure CTA review size is 3 items.
- The first review question is sent as a new reply so response-time measurement uses the review question message date.
- `rv:*` callbacks handle hint, answer, exit, stale, malformed, duplicate, and wrong-user cases.

Any standalone `/review` command is future scope unless explicitly promoted back into the MVP.

## M5. Carryover and Backlog

목표:

못 본 단어와 약한 단어를 다음 Exposure 계획에 자연스럽게 섞는다.

산출물:

- daily_learning_states 생성
- carryover 계산
- backlog 분리
- 다음 발송 후보 우선순위
- /today 상태 보강
- 목표 조정 제안 메시지

완료 기준:

- 오늘 보지 못한 단어가 다음 계획 후보에 들어간다.
- 적극 이월은 오늘 목표의 2배까지만 반영된다.
- 초과분은 backlog로 분리된다.
- 사용자 메시지에 "실패", "밀림", "미처리"를 쓰지 않는다.

의존성:

- M4

## M6. Pilot Readiness

목표:

1명이 7일 동안 실제로 써볼 수 있는 상태를 만든다.

산출물:

- seed/test vocabulary
- 1주일 시뮬레이션
- 로컬 실행 가이드
- 운영 로그 점검
- MVP metric 산출 쿼리 초안

완료 기준:

- 7일 시뮬레이션에서 backlog가 폭주하지 않는다.
- 주요 이벤트가 추적된다.
- 로컬에서 재현 가능한 검증 순서가 있다.
- 파일럿 사용자에게 줄 수 있는 사용 안내가 있다.

의존성:

- M5

## M7. Persistence Slice

목표:

기본 명령 흐름을 실제 Prisma/PostgreSQL persistence에 연결한다.

산출물:

- Prisma client factory
- User repository Prisma adapter
- Vocabulary repository Prisma adapter
- app composition
- Telegram bot entrypoint와 Prisma repository 연결
- local verification guide 갱신

완료 기준:

- `/start`가 user와 default settings를 DB에 만든다.
- 같은 Telegram user의 `/start`는 기존 user를 재사용한다.
- `/add`는 `userId + normalizedTerm` 기준 중복을 막는다.
- `/list`는 active vocabulary만 보여준다.
- `/today`는 daily state가 없어도 기본 summary를 보여준다.
- `/pause`와 `/resume`은 DB user status를 갱신한다.
- Prisma generate/build/test/migrate가 실행된다.

의존성:

- M6

## M8. Planner Persistence

목표:

실제 DB에 exposure batch와 batch item 목록을 저장해서 sender가 예정된 단어 목록을 복원할 수 있게 한다.

산출물:

- `exposure_batch_items` schema
- Planner Prisma adapter
- planned item snapshot 저장
- planner persistence contract test
- sender/carryover를 위한 schema decision 기록

완료 기준:

- 같은 plan을 두 번 저장해도 `idempotencyKey` 기준으로 중복 batch가 생기지 않는다.
- 각 batch item은 batch 안에서 sequence를 가진다.
- 각 batch item은 vocabulary item id와 term/meaning snapshot을 가진다.
- sender가 batch id로 ordered item list를 복원할 수 있는 schema가 있다.
- Prisma generate/build/test/migrate가 실행된다.

의존성:

- M7

## M9. Sender Persistence

목표:

실제 DB에 저장된 due exposure batch를 원자적으로 claim하고, Telegram 발송 결과를 batch/event/vocabulary/daily state에 기록한다.

산출물:

- Sender Prisma adapter
- atomic due batch claim
- sent/failed status transition
- exposure event 생성
- vocabulary exposure counter 갱신
- daily learning state exposed count 갱신
- sender persistence contract test

완료 기준:

- due, scheduled, active user batch만 claim된다.
- 동시에 여러 worker가 claim해도 같은 batch는 한 번만 sending 상태가 된다.
- wrong lock owner는 sent/failed 기록을 만들 수 없다.
- sent 기록 시 ordered batch items가 exposure events로 저장된다.
- sent 기록 시 vocabulary `lastExposedAt`과 `exposureCount`가 갱신된다.
- failed 기록 시 batch status와 lastError가 갱신된다.
- Prisma generate/build/test/migrate가 실행된다.

의존성:

- M8

## M10. Run Once Execution Loop

목표:

외부 스케줄러 없이도 명시적 명령 한 번으로 오늘의 exposure 계획과 due batch 발송을 실행할 수 있게 한다.

산출물:

- daily planner runner
- sender runner
- `plan:once` script
- `send:once` script
- `exposure:once` script
- runner unit tests

완료 기준:

- active user와 active vocabulary를 조회해 오늘 batch를 계획한다.
- planner runner는 user timezone 기준 learning date를 사용한다.
- planner runner는 기존 batch skip count를 결과로 반환한다.
- sender runner는 due batch를 최대 개수까지 drain한다.
- sender runner는 sent/failed/no-due 결과를 집계한다.
- `exposure:once`가 plan once 후 send once를 순서대로 실행한다.
- Prisma generate/build/test/migrate가 실행된다.

의존성:

- M9

## M11. Review Persistence

목표:

선택적 Review 세션의 문항 목록, 힌트 상태, 첫 상호작용 시각, 답변 기록을 실제 DB에 저장한다.

산출물:

- `review_session_items` schema
- Review Prisma adapter
- session item snapshot 저장
- hint/first interaction persistence
- answer idempotency 처리
- review persistence contract test

완료 기준:

- Review session 생성 시 ordered item snapshot이 저장된다.
- session 조회 시 ordered item list가 복원된다.
- hint 사용은 active/current sequence에서만 기록된다.
- first interaction은 최초 한 번만 기록된다.
- answer 저장은 active/current sequence에서만 가능하다.
- duplicate answer callback은 중복 저장되지 않는다.
- complete/abandon/expire 상태 전이는 active session에만 적용된다.
- Prisma generate/build/test/migrate가 실행된다.

의존성:

- M10

## M12. Review Callback Wiring

목표:

Telegram review 버튼 callback을 DB-backed `ReviewService`에 연결한다.

산출물:

- pure review callback handler
- grammY callback wiring
- hint/answer/exit callback 처리
- stale/malformed review callback 처리
- callback handler unit test

완료 기준:

- `rv:h:*` callback은 hint를 표시하도록 기존 메시지를 수정한다.
- `rv:a:*` callback은 answer를 저장하고 다음 문항 또는 summary를 표시한다.
- `rv:e:*` callback은 session을 abandon하고 summary를 표시한다.
- answer callback은 Telegram message date를 `questionSentAt`으로 사용한다.
- message date가 없으면 answer를 저장하지 않는다.
- malformed `rv:` callback은 stale 안내로 처리된다.
- edit 실패는 DB 기록을 재시도하게 만들지 않는다.
- Prisma generate/build/test/migrate가 실행된다.

의존성:

- M11

## M13. Exposure-To-Review Callback

목표:

Exposure 메시지의 `3개만 점검` 버튼을 DB-backed Review session 시작으로 연결한다.

산출물:

- exposure callback parser
- exposure callback handler
- sent batch item review source
- grammY callback routing
- exposure callback unit tests

완료 기준:

- `ex:r:<batchId>` callback은 sent batch의 ordered items를 읽는다.
- review 후보는 기본 3개로 제한한다.
- ReviewService가 새 session을 만들고 첫 질문을 반환한다.
- bot은 exposure message를 첫 review question으로 edit한다.
- `ex:read:<batchId>`는 review를 시작하지 않고 read-only 안내로 처리한다.
- malformed `ex:` callback은 stale 안내로 처리된다.
- Prisma generate/build/test/migrate가 실행된다.

의존성:

- M12

## 멀티에이전트 운영 규칙

- 한 worker는 하나의 마일스톤 또는 명확한 파일 영역만 담당한다.
- DB schema 변경 worker와 bot command worker는 동시에 같은 모델 파일을 고치지 않는다.
- 통합 전에는 각 worker가 변경 파일, 실행한 검증, 남은 리스크를 보고한다.
- 통합자는 중복 발송, timezone, callback/session, user-facing wording을 최종 확인한다.

## 충돌 위험 영역

### Prisma Schema

거의 모든 마일스톤이 의존한다.
M0에서 먼저 contract를 잠그고, 이후 schema 변경은 통합자가 직접 조정한다.

### vocabulary_items 상태/우선순위

M1, M2, M4, M5가 모두 참조한다.
active/archived, exposure_count, review_count, mistake_count는 초기에 고정한다.

### exposure_batches.status

M2 planner와 M3 sender가 공유한다.
상태 전이는 `scheduled -> sending/locked -> sent/failed/skipped` 흐름으로 관리한다.

### callback data format

M3 Exposure CTA와 M4 Review callback이 공유한다.
짧은 prefix와 DB lookup 원칙을 유지한다.

### daily_learning_states

M2 계획, M3 발송, M5 carryover가 모두 영향을 준다.
writer 책임은 M5로 두되, M2/M3는 필요한 최소 카운트만 갱신한다.

## 우선 실행

1. M0 Foundation
2. M1 User and Vocabulary Loop
3. M2 Schedule Planner

M3 이후부터는 Telegram 실제 토큰과 로컬 DB 실행 환경이 필요하다.

## 가장 먼저 실행할 작업 3개

1. Schema contract 고정
   - users
   - user_settings
   - vocabulary_items
   - exposure_batches
   - exposure_events
   - review_sessions
   - review_answers
   - daily_learning_states

2. 시간/스케줄 계산 명세화
   - learning_date
   - allowed window
   - max pings/day
   - min interval
   - batch size
   - idempotency key

3. M1 최소 command loop 착수
   - /start
   - /help
   - /add
   - /list
   - /today skeleton

## M13 Implementation Alignment Note

- `ex:r:<batchId>` loads ordered items from a sent exposure batch and scopes lookup to the callback sender's Telegram user id.
- The exposure CTA review size is 3 items.
- The bot sends the first review question as a new reply instead of editing the exposure message, preserving Telegram message-date based response-time measurement.
- Callback queries are acknowledged before DB-backed callback work starts.
- `ex:read:<batchId>` acknowledges read-only intent without starting review.
- malformed `ex:` callbacks return a stale acknowledgement.
- Duplicate `ex:r` session idempotency and `rv:*` ownership checks are handled in M14.

## M14 Implementation Alignment Note

- Exposure-sourced review sessions carry a unique `sourceExposureBatchId`.
- Repeated `ex:r:<batchId>` taps reuse an active non-expired review session.
- Terminal or expired exposure-sourced sessions are not recreated for the same batch.
- `rv:*` callbacks check that the Telegram callback sender owns the review session before hint, answer, or exit actions run.
- Empty review session ids in callback data are rejected as malformed.

## M15 Implementation Alignment Note

- `ex:read:<batchId>` records `exposure_events.opened_at` for unopened sent events in that batch.
- `ex:r:<batchId>` also records opened state before review starts or resumes.
- Opened state writes require a sent batch owned by the callback Telegram user.
- Existing `opened_at` values are preserved.
- Read-only callbacks never start review.

## M16 Implementation Alignment Note

- Daily planning now loads recent weak review answers for the planning user.
- `unknown` and `unsure` review answers are fed into `selectNextExposureCandidates`.
- Weak review items are prioritized before ordinary new or long-unexposed items.
- Duplicate weak answers for the same vocabulary item are collapsed to the latest signal.
- Planning-time daily state carryover/backlog counts are handled in M17.

## M17 Implementation Alignment Note

- Daily planning upserts `daily_learning_states` for active users with vocabulary.
- `target_count` is written from user settings.
- `carryover_count` and `backlog_count` are written from priority/planner output.
- Existing `exposed_count` and `reviewed_count` are preserved on update.
- Sender still owns `exposed_count` increments after successful Telegram delivery.

## M18 Implementation Alignment Note

- Added an operational smoke checklist for the current MVP loop.
- Checklist covers command, planning, sending, exposure callback, review callback, weak review priority, and `/today` state evidence.
- Checklist records current runtime blocker: Node.js/npm are not available in this workspace.

## M19 Implementation Alignment Note

- Review answer persistence increments `daily_learning_states.reviewed_count`.
- Duplicate or stale answer callbacks do not increment reviewed count.
- Review learning date is computed from the session user's timezone.
- Planning, sender, and review now own separate daily state counters: target/carryover/backlog, exposed, reviewed.

## M20 Implementation Alignment Note

- Added `docs/m20-pilot-readiness-gate.md` as the operational gate after the M18 smoke checklist.
- The 1-user pilot starts only after runtime build/test/migration and smoke evidence exist.
- The gate defines go/no-go criteria, stop conditions, daily operator routine, evidence pack, data notice, and rollback procedure.
- Manual `plan:once` and `send:once` remain the safer pilot path until recurring scheduling is explicitly accepted.

## M21 Implementation Alignment Note

- Added `docs/m21-runtime-evidence-queries.md` with copy-ready runtime commands and `psql` evidence queries.
- Added the initial Prisma migration SQL for the current PostgreSQL schema.
- Added `prisma:validate` and `prisma:migrate:deploy` scripts for deterministic preflight.
- Runtime evidence now has a local `evidence/` folder convention tied to the commit hash.
- The query pack covers runtime gates, planning, sending, exposure callbacks, review callbacks, duplicate checks, allowed-window checks, max-pings checks, and pilot metrics.
- Added `evidence/` to `.gitignore` to avoid committing pilot artifacts.

## M22 Implementation Alignment Note

- Added `npm run preflight` as a no-send runtime gate.
- Preflight validates required env vars, Telegram token shape, PostgreSQL connectivity, required public tables, required Prisma enums, Prisma model read paths, and applied/unresolved migration evidence.
- Preflight prints JSON evidence and exits nonzero when token, app wiring, schema, model, or migration evidence is missing.
- M18, M20, M21, and M6 runtime command lists now include preflight after migration deploy.

## M23 Implementation Alignment Note

- Added Docker Compose for local PostgreSQL.
- Added `db:up`, `db:down`, and `db:logs` scripts.
- Added Node/npm engine expectations.
- Expanded `.env.example` with local runtime guidance.
- Added `scripts/load-env.ps1` for explicit PowerShell `.env` loading.
- Added a Docker Compose `psql` fallback note to M21.
- Added `docs/m23-local-runtime-bootstrap.md` for running M21, M18, and M20 on a real machine.

## M24 Implementation Alignment Note

- Extracted unit-testable preflight checks into `src/jobs/preflight-checks.ts`.
- Added tests for Telegram token validation, final preflight `ok` evaluation, and error message formatting.
- Runtime DB/Prisma checks remain in `src/jobs/preflight.ts`.

## M25 Implementation Alignment Note

- Added GitHub Actions CI for Node.js 22 and PostgreSQL 16.
- CI runs install, Prisma validate/generate/migrate deploy, runtime preflight, TypeScript build, and unit tests.
- CI uses a non-secret dummy Telegram token with valid shape and does not send Telegram messages.
- CI remains supporting evidence; M18/M20 still require real sandbox smoke before pilot go/no-go.

## M26 Implementation Alignment Note

- Added `/settings` as the MVP user-facing settings command.
- Users can view and change N/day, allowed time window, and max pings/day.
- Settings changes affect the next planning run; existing scheduled batches are not replanned by M26.
- Added Prisma/in-memory settings update support and command/parser tests.

## M27 Implementation Alignment Note

- Added `scripts/preflight-diagnostics.ps1` as a dependency-free local runtime blocker triage tool.
- Diagnostics check Node.js, npm, Docker, Docker Compose, optional psql, `.env`, token shape, database port reachability, repo files, and package lockfile presence without printing secrets.
- M23 and M21 now route users through diagnostics before runtime evidence commands.
- `npm run preflight` remains the authoritative app/runtime gate; M27 does not replace migrations, build, tests, or Telegram sandbox smoke.

## M28 Implementation Alignment Note

- Added `/remove <term>` to archive vocabulary without deleting learning history.
- Added `/archive <term>` as an alias and repository-level `archiveVocabulary`.
- Archived vocabulary disappears from `/list`, `/today` active counts, and future planning.
- `/add` reactivates an archived duplicate term and updates its meaning.
- Existing scheduled exposure/review snapshots are not rewritten by M28.

## M29 Implementation Alignment Note

- Rewrote `Verification Gates.md` for the current M0-M28 implementation.
- Current gates now include `/settings`, `/remove`, exposure CTA review, runtime diagnostics, M18 smoke, M20 go/no-go, and M21 evidence.
- Removed the outdated standalone `/review` command requirement from the MVP completion gates.
- Added a current completion status that separates implemented features from missing runtime, Telegram smoke, and pilot evidence.

## M30 Implementation Alignment Note

- Added `scripts/new-evidence-run.ps1` to create ignored local evidence folders.
- Evidence runs capture commit hash, git status, git diff stat, prerequisite diagnostics, README, and a pending checklist.
- M21 and M23 now recommend the initializer before collecting runtime command output.
- Generated evidence remains local-only and does not count as M18/M20/M21 pass evidence by itself.

## M31 Implementation Alignment Note

- Synced M21, M23, M20, and M6 runbooks with the current command surface.
- Runtime and pilot command smoke now include `/remove`, re-add, `/settings`, `/pause`, and `/resume`.
- Runbooks now state that settings changes must happen before `plan:once` to affect the next planning run.
- Pilot evidence now asks for `user_settings` and vocabulary archive/re-add artifacts.

## M32 Implementation Alignment Note

- Rewrote `Technical Architecture.md` as the current source of truth for stack rationale.
- Confirmed Node.js 22+, TypeScript, grammY, PostgreSQL 16, Prisma, Vitest, tsx, and Docker Compose PostgreSQL as the MVP stack.
- Documented why Python, SQLite, web-first, hosted scheduler-first, and AI-first approaches are deferred.
- Updated `Implementation Plan.md` so Telegraf is no longer presented as an active equal option.
- Scheduler trigger remains undecided until DB-backed claim/send/record runtime evidence exists.

## M33 Implementation Alignment Note

- Added `docs/m33-scheduler-readiness-decision.md`.
- Kept recurring scheduling deferred for the 1-user pilot.
- Documented current sender support and missing automatic retry/stale `sending` recovery.
- Added go/no-go criteria before enabling any recurring trigger.
- Updated M10, M20, M21, and the risk register to point at the scheduler readiness decision.

## M34 Implementation Alignment Note

- Added `scripts/check-sender-state.ps1` as a read-only operator diagnostic.
- Added `docs/m34-sender-state-diagnostics.md`.
- The diagnostic reports stale `sending`, recent `failed`, due `scheduled`, duplicate Telegram message ids, max-pings candidates, allowed-window candidates, and due paused/blocked-user batches.
- M21, M23, M20, and M33 now reference the sender state diagnostic before sending or accepting recurring scheduler risk.

## M35 Implementation Alignment Note

- Added `-UseDockerCompose` to `scripts/check-sender-state.ps1`.
- The sender state diagnostic can now run through the M23 Docker Compose PostgreSQL service when host `psql` is unavailable.
- M21, M23, M33, and M34 docs now include the Docker fallback command.

## M36 Implementation Alignment Note

- Added `scripts/capture-runtime-evidence.ps1`.
- Added `docs/m36-runtime-evidence-capture.md`.
- The capture wrapper records repeatable M21 command outputs and a JSON exit-code manifest into an evidence folder.
- Send steps are opt-in through `-IncludeSend`.
- Telegram command smoke, screenshots, callbacks, M18 checklist, M20 go/no-go, and M6 pilot evidence remain manual.

## M37 Implementation Alignment Note

- Added `scripts/audit-evidence-pack.ps1`.
- Added `docs/m37-evidence-pack-audit.md`.
- The audit reports missing runtime files, failed capture manifest steps, optional send evidence gaps, optional Telegram smoke gaps, optional pilot decision gaps, and unchecked checklist items.
- The audit remains read-only and does not replace human M18/M20 review.

## M38 Implementation Alignment Note

- Added `docs/m38-mvp-readiness-snapshot.md`.
- Updated `Verification Gates.md` to reflect the current M37 evidence toolchain.
- Current pilot decision remains no-go until real runtime, Telegram, DB, M20, and pilot evidence exist.
- Recommended next execution order is M23 -> M36 -> M18 -> M37 -> M20 -> M6. M42 later inserts a pre-M20 operator decision matrix between M37 and M20.

## M39 Implementation Alignment Note

- `scripts/new-evidence-run.ps1` now creates `DATA-NOTICE.md` and `M20-DECISION.md` templates.
- `scripts/audit-evidence-pack.ps1` now supports `-RequireDataNotice`.
- M20/M37/M38 docs now route operators to fill the generated data notice and go/no-go templates before treating M20 as passed.

## M40 Implementation Alignment Note

- Added root-level `NEXT-RUNTIME-STEPS.md`.
- Condensed the real runtime execution path into copy-ready commands.
- Kept recurring scheduling out of scope until M33 is accepted with evidence.

## M41 Implementation Alignment Note

- Added root-level `README.md` as the project entrypoint.
- Linked current runtime steps, MVP readiness, product overview, stack rationale, and verification gates.
- Made the current no-go state and safety rules visible before runtime execution.

## M42 Implementation Alignment Note

- Added `docs/m42-pre-m20-operator-decision-matrix.md`.
- Inserted M42 between M37 evidence audit and M20 final go/no-go.
- Added immediate no-go checks and a compact human-review matrix for runtime, Telegram, planning, sending, callbacks, daily state, consent, and operator control evidence.

## M43 Implementation Alignment Note

- `scripts/new-evidence-run.ps1` now generates `M42-OPERATOR-MATRIX.md`.
- `scripts/audit-evidence-pack.ps1` now supports `-RequireDecisionMatrix`.
- Final pre-M20 audit commands now require the M42 operator matrix without making it a default M37 requirement.

## M44 Implementation Alignment Note

- Added `docs/m44-operator-stop-drill.md`.
- `scripts/new-evidence-run.ps1` now generates `STOP-DRILL.md`.
- `scripts/audit-evidence-pack.ps1` now supports `-RequireStopDrill`.
- M20 readiness now requires explicit stop drill evidence or dry review before pilot go.

## M45 Implementation Alignment Note

- Added `docs/m45-sender-recovery-note.md`.
- `scripts/new-evidence-run.ps1` now generates `SENDER-RECOVERY-NOTE.md`.
- `scripts/audit-evidence-pack.ps1` now supports `-RequireSenderRecoveryNote`.
- Sender recovery remains manual and evidence-first for v0.1; no automatic retry or stale-lock recovery was added.

## M46 Implementation Alignment Note

- Added `docs/m46-pilot-daily-evidence.md`.
- `scripts/new-evidence-run.ps1` now generates `M46-DAILY-PILOT-LOG.md` and `M46-FINAL-METRICS.md`.
- `scripts/audit-evidence-pack.ps1` now supports `-RequireDailyPilotLog` and `-RequireFinalMetrics`.
- M46 records the 7-day pilot evidence after M20 go without replacing M6 or M21.

## M47 Implementation Alignment Note

- `scripts/audit-evidence-pack.ps1` now supports named `-Profile` values.
- Added `docs/m47-evidence-audit-profiles.md`.
- Runtime docs now use `pre-m42`, `pre-m20`, and `post-pilot` audit profiles for common operator flows.

## M48 Implementation Alignment Note

- `scripts/audit-evidence-pack.ps1` now supports `-ListProfiles`.
- Profile discovery runs without `-EvidencePath` and prints profile names, aliases, requirements, and intended use.
- Runtime docs now show the profile discovery command before common M42/M20 audit profile use.

## M49 Implementation Alignment Note

- `scripts/new-evidence-run.ps1` now generates `NEXT-STEPS.md` inside each evidence folder.
- The generated card keeps the evidence run in `NOT PASSED` status while listing the immediate runtime, Telegram smoke, send, template, and audit commands.
- The card points back to `NEXT-RUNTIME-STEPS.md` as canonical and includes M48 profile discovery before profile audit commands.

## M50 Implementation Alignment Note

- Refreshed `Projects/Telegram SRS Bot/Verification Gates.md` so it reflects evidence tooling through M49.
- Added M42 operator matrix completion as an explicit MVP completion requirement.
- Added M44, M45, M46, M47, M48, and M49 evidence helpers to the gate evidence index without weakening runtime or pilot evidence requirements.

## M51 Implementation Alignment Note

- `ExposureSender` now returns `sent_unrecorded` when Telegram send succeeds but the DB sent-state write is not recorded.
- `ExposureSender` now returns `failed_unrecorded` when Telegram send fails but the DB failed-state write is not recorded.
- `ExposureSenderRunner` reports `unrecordedCount` and stops draining more batches after an unrecorded outcome.
- Unrecorded outcomes remain operator stop/recovery conditions, not automatic retry or stale-lock recovery.

## M52 Implementation Alignment Note

- Added a shared sender run exit helper for unrecorded sender outcomes.
- `send:once` and `exposure:once` now share the same nonzero exit behavior when `unrecordedCount` is greater than 0.
- This keeps the combined plan-and-send command aligned with M51 stop semantics.

## M53 Implementation Alignment Note

- `scripts/capture-runtime-evidence.ps1` now writes `runtime-capture-manifest.json` even when stopping on the first failed command.
- The manifest records `stoppedByFailure` and `failureMessage`.
- Failed captures still exit nonzero and do not count as passing runtime evidence.

## M54 Implementation Alignment Note

- Runtime stop-rule docs now mention both `send:once` and `exposure:once` for unrecorded sender outcomes.
- Generated evidence `NEXT-STEPS.md` cards now use the same wording.
- Command behavior is unchanged from M51/M52.

## M55 Implementation Alignment Note

- Review CTA callbacks now require exposure-open recording before starting review.
- If `markBatchOpened` fails, the exposure callback returns a stale notification response and does not call `startSession`.
- This aligns review CTA behavior with M18 expected `exposure_events.opened_at` evidence.

## M56 Implementation Alignment Note

- Review answer callbacks now require the next-sequence or completed session transition to be recorded before showing progress or completion.
- Review abandon callbacks now require the abandoned status transition to be recorded before showing a completion summary.
- If a transition write returns false, the service returns stale instead of presenting DB-unconfirmed success.

## M57 Implementation Alignment Note

- Review answer persistence now carries explicit advance or complete transition intent.
- Prisma answer persistence records the answer and answer-driven session transition inside one transaction.
- If the answer-driven transition updates no rows, the repository returns stale instead of committing vocabulary or daily reviewed-count effects.

## M58 Implementation Alignment Note

- The service-facing `ReviewRepository` contract no longer exposes separate answer-driven `setCurrentSequence` or `completeSession` calls.
- Review answer progression now goes through the M57 `saveAnswer` transition intent.
- Concrete adapter methods remain available for adapter-level tests and diagnostics.

## M59 Implementation Alignment Note

- Runtime evidence capture now stops by default when `git status --short` is dirty.
- Dirty capture attempts still write `runtime-capture-manifest.json` with worktree status.
- Evidence audit fails runtime manifests where `worktreeDirty` is true.

## M60 Implementation Alignment Note

- Added `scripts/runtime-evidence-precheck.ps1` as a short blocker triage command before runtime capture.
- The precheck combines clean git state, evidence script presence, evidence gitignore, and preflight diagnostics.
- The precheck is not runtime evidence; M36 capture, M18 smoke, M37 audit, M42 matrix, and M20 decision remain required.

## M61 Implementation Alignment Note

- Generated evidence folders now include M60 precheck text, JSON, and exit-code files.
- Evidence audit reports those files as optional triage records.
- Precheck capture is context only and does not replace runtime gate evidence.

## M62 Implementation Alignment Note

- Evidence audit now reads `00-runtime-evidence-precheck.json`.
- The audit prints an optional precheck summary with required failure and warning counts.
- Precheck summary warnings do not replace M36 runtime capture, M37 audit failures, M18 smoke, M42 matrix, M20 decision, or pilot evidence.

## M63 Implementation Alignment Note

- Runtime diagnostics now include optional `action` hints for failed or warning checks.
- Runtime evidence precheck preserves those hints in JSON and prints `Next:` lines in text output.
- These hints help clear runtime blockers but do not count as runtime, Telegram, M20, or pilot evidence.

## M64 Implementation Alignment Note

- `scripts/new-evidence-run.ps1` now generates `RUNTIME-BLOCKERS.md` from the runtime precheck JSON.
- The card lists required failures, warnings, and `Next:` actions for runtime handoff.
- `scripts/audit-evidence-pack.ps1` checks the card as optional context, not pass evidence.

## M65 Implementation Alignment Note

- Refreshed `docs/m38-mvp-readiness-snapshot.md` so it reflects evidence tooling through M64.
- The recommended execution order now starts with runtime precheck and `RUNTIME-BLOCKERS.md`.
- Verification Gates and README now link the M60-M65 readiness/evidence handoff documents.

## M66 Implementation Alignment Note

- Added `scripts/static-contract-audit.ps1` for PowerShell-only package/schema/evidence-helper contract checks.
- Runtime evidence precheck now runs the static contract audit as a required precheck.
- Evidence folders capture static audit text, JSON, and exit-code files.
- Evidence audit checks static audit files as optional triage records.

## M67 Implementation Alignment Note

- Added the static contract audit command to `NEXT-RUNTIME-STEPS.md`.
- Generated evidence `NEXT-STEPS.md` cards now show static contract audit before runtime precheck.
- The static audit remains triage only and does not replace runtime evidence.

## M68 Implementation Alignment Note

- `scripts/static-contract-audit.ps1` now checks the initial migration SQL for required enum, table, index, and foreign-key statements.
- Added `docs/m68-migration-static-guardrail.md`.
- Migration static checks remain string-based triage and do not replace Prisma/PostgreSQL runtime evidence.

## M69 Implementation Alignment Note

- `scripts/audit-evidence-pack.ps1` now summarizes `00-static-contract-audit.json`.
- The summary reports optional OK/WARN contract context without changing runtime evidence requirements.
- Added `docs/m69-static-audit-summary.md`.

## M70 Implementation Alignment Note

- `scripts/audit-evidence-pack.ps1` now reports `nextActions` for required failures.
- Text audit output prints a concise `Next actions for required failures` section.
- Optional warnings, precheck summaries, and static summaries remain context only and are not promoted into gate failures.
- Added `docs/m70-audit-next-actions.md`.

## M71 Implementation Alignment Note

- `scripts/audit-evidence-pack.ps1` now supports `-RequireDbEvidence`.
- Added the `db-evidence` named audit profile.
- `pre-m42` and `pre-m20` profiles now require M21 DB files `14` through `33`.
- Pilot metric files `34` through `37` remain post-pilot inputs and are not required by the pre-M20 DB evidence switch.
- Added `docs/m71-db-evidence-audit.md`.

## M72 Implementation Alignment Note

- `scripts/audit-evidence-pack.ps1` now supports `-RequirePilotMetrics`.
- The `post-pilot` profile now requires M21 pilot metric files `34` through `37`.
- The `pilot-daily`, `pre-m42`, `pre-m20`, and `db-evidence` profiles do not require pilot metric files.
- Added `docs/m72-post-pilot-metrics-audit.md`.

## M73 Implementation Alignment Note

- `scripts/static-contract-audit.ps1` now checks `src/bot/grammy-bot.ts`.
- Static audit verifies the MVP bot commands: `/start`, `/help`, `/add`, `/remove`, `/list`, `/today`, `/settings`, `/pause`, and `/resume`.
- Static audit verifies that no standalone `bot.command("review", ...)` route is wired.
- The existing `/archive` alias remains allowed but is not part of the MVP required command list.
- Added `docs/m73-bot-command-surface-audit.md`.

## M74 Implementation Alignment Note

- `scripts/static-contract-audit.ps1` now checks `src/domain/defaults.ts` and `src/scheduler/planner.ts`.
- Static audit verifies code and Prisma defaults for timezone, N/day, allowed window, max pings/day, and minimum ping interval.
- Static audit verifies planner min/max batch size and the automatic batch-size clamp.
- Static audit verifies the exposure message 8-item cap guard.
- Added `docs/m74-planner-policy-static-audit.md`.

## M75 Implementation Alignment Note

- `scripts/static-contract-audit.ps1` now checks sender unrecorded-outcome safety contracts.
- Static audit verifies `sent_unrecorded`, `failed_unrecorded`, `unrecordedCount`, sender-run exit helper usage, and nonzero exit-code branches.
- Static audit verifies `exposure:once` runs planning before sending.
- Added `docs/m75-sender-safety-static-audit.md`.

## M76 Implementation Alignment Note

- `scripts/static-contract-audit.ps1` now checks exposure CTA and review callback safety contracts.
- Static audit verifies `ex:r:<batchId>` loads user-scoped sent batch items, records opened state, and starts/reuses review in that order.
- Static audit verifies `rv:*` callbacks check Telegram session ownership before hint, answer, or exit handling.
- Static audit verifies duplicate answer taps and answer-driven transitions remain guarded against double-counting.
- Added `docs/m76-review-callback-static-audit.md`.

## M77 Implementation Alignment Note

- `scripts/audit-evidence-pack.ps1` now supports `-RequireCallbackSmoke`.
- `pre-m42`, `pre-m20`, and `exposure-callback` profiles now require callback smoke evidence files.
- Callback evidence filenames are standardized as `39-exposure-callback-smoke.*` and `40-review-callback-smoke.*`.
- Added `docs/m77-callback-smoke-audit.md`.

## M78 Implementation Alignment Note

- `pre-m42` and `pre-m20` profiles now require `38-exposure-once.txt` before callback smoke review.
- Wildcard evidence checks now reject empty files.
- M42 and M20 source docs and generated templates now require `38-exposure-once.txt`, `39-exposure-callback-smoke.*`, `40-review-callback-smoke.*`, and `exposure-callback` audit output.
- Static audit verifies the operator callback evidence requirements to prevent template drift.
- Added `docs/m78-operator-callback-evidence-alignment.md`.

## M79 Implementation Alignment Note

- Added `scripts/update-runtime-blockers.ps1` to refresh precheck evidence and regenerate `RUNTIME-BLOCKERS.md` inside an existing evidence folder.
- `RUNTIME-BLOCKERS.md` now separates repository/static contract blockers, local runtime diagnostic blockers, repository handoff blockers, static warnings, and diagnostic warnings.
- The blocker card shows runtime capture as the next valid command only after required failures are cleared.
- M38, M60, M64, and `NEXT-RUNTIME-STEPS.md` now describe the refresh-until-passed flow.
- Static audit verifies the blocker refresh script, source summary, and runtime runbook alignment.
- Added `docs/m79-runtime-blocker-source-summary.md`.

## M80 Implementation Alignment Note

- `scripts/runtime-evidence-precheck.ps1` now requires `scripts/update-runtime-blockers.ps1`.
- Runtime precheck text output and JSON `nextCommands` now include blocker refresh before runtime capture.
- Static audit verifies the precheck refresh-before-capture handoff ordering.
- Added `docs/m80-precheck-refresh-handoff-alignment.md`.

## M81 Implementation Alignment Note

- `scripts/audit-evidence-pack.ps1` now fails missing, invalid, or failed runtime precheck summaries.
- Evidence audit now requires `RUNTIME-BLOCKERS.md` to say `PRECHECK PASSED - RUNTIME EVIDENCE STILL REQUIRED`.
- Audit next actions route precheck/blocker failures to `scripts/update-runtime-blockers.ps1`.
- Static audit verifies the precheck/blocker audit gate.
- Added `docs/m81-precheck-blocker-audit-gate.md`.

## M82 Implementation Alignment Note

- `scripts/audit-evidence-pack.ps1` now requires matching manifest step records for required runtime evidence files.
- Exposure-once evidence now requires `includeExposureOnce: true` and a passing `exposure once -> 38-exposure-once.txt` step in `runtime-capture-manifest.json`.
- This prevents `38-exposure-once.txt` from satisfying callback-readiness audits unless the runtime capture manifest also proves `-IncludeExposureOnce` was used and completed.
- Static audit verifies the manifest flag and required-step contracts.
- Added `docs/m82-exposure-once-manifest-audit.md`.

## M83 Implementation Alignment Note

- `scripts/audit-evidence-pack.ps1` now gives targeted next actions for M82 manifest failures.
- `runtime manifest required steps` points operators to rerun capture until every required output has a matching non-skipped zero-exit manifest step.
- `send manifest flag` points operators to rerun runtime capture with `-IncludeSend -FailOnSenderRisk`.
- `exposure once manifest flag` points operators to rerun runtime capture with `-IncludeExposureOnce`.
- Static audit verifies those next-action mappings.
- Added `docs/m83-manifest-next-actions.md`.

## M84 Implementation Alignment Note

- Manual send and exposure-once commands are now documented as diagnostic-only, not profile-passing M37 evidence.
- Callback/pre-M42 capture commands now use one manifest-backed run with both `-IncludeSend` and `-IncludeExposureOnce`.
- This avoids a later exposure-only capture overwriting the manifest proof for send evidence.
- M37 docs now state that `-RequireSend` also requires `includeSend: true` and passing send step records in `runtime-capture-manifest.json`.
- Static audit verifies the manual-command caveats and combined manifest capture commands.
- Added `docs/m84-manual-command-manifest-alignment.md`.

## M85 Implementation Alignment Note

- `scripts/capture-runtime-evidence.ps1` now records the current git commit in `runtime-capture-manifest.json`.
- `scripts/audit-evidence-pack.ps1` now fails when manifest `commit` does not match `commit.txt`.
- `scripts/audit-evidence-pack.ps1` now fails when manifest `evidencePath` does not match the audited folder.
- Static audit verifies the runtime manifest provenance checks.
- Added `docs/m85-runtime-manifest-provenance.md`.

## M86 Implementation Alignment Note

- `scripts/audit-evidence-pack.ps1` now gives targeted next actions for manifest commit and evidencePath mismatches.
- Generated evidence-folder `NEXT-STEPS.md` cards now state that `runtime-capture-manifest.json` must match the evidence folder path and `commit.txt`.
- Static audit verifies the provenance next-action and generated-card contracts.
- Added `docs/m86-manifest-provenance-next-actions.md`.
