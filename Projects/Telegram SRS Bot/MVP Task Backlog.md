# MVP Task Backlog

Status: historical task decomposition

This backlog records the original implementation breakdown. It is not the current status source. Some tasks mention a standalone `/review`; the current v0.1 starts Review only from an Exposure CTA.

Use [MVP Milestones](./MVP%20Milestones.md) for milestone state and [Implementation Plan](./Implementation%20Plan.md) for active work.

## 목적

마일스톤을 실제 작업 티켓으로 쪼개고, 멀티에이전트에게 안전하게 나눠줄 수 있는 단위를 유지한다.

## M0. Foundation

### M0-T1. Project Scaffold

Owner: Main Integrator or Architecture Worker

작업:

- package.json
- TypeScript config
- src entrypoint
- test runner
- lint/format 기본값

완료 기준:

- npm script로 build/test/dev가 실행된다.

### M0-T2. Prisma Schema Contract

Owner: Architecture Worker

작업:

- Prisma schema 작성
- migration 생성
- unique/index 반영
- enum/status 정의

완료 기준:

- 빈 DB에서 migration 성공
- 핵심 unique constraint 테스트 가능

### M0-T3. Env and Health Check

Owner: Architecture Worker

작업:

- env validation
- DATABASE_URL
- TELEGRAM_BOT_TOKEN
- health check 또는 health command

완료 기준:

- 환경 변수 누락 시 명확한 오류
- DB/token 상태 구분 가능

### M0-T4. Time Helper

Owner: Architecture Worker

작업:

- user timezone 기준 learning_date
- allowed window 검증
- scheduled_for UTC 변환
- 자정 넘는 window 거부

완료 기준:

- KST 00:01, 23:59, UTC 날짜 차이 테스트 통과

### M0-T5. Telegram Send Wrapper

Owner: Bot UX Worker

작업:

- sendMessage wrapper
- success/failed/blocked/rate_limited 분류
- telegram_message_id 반환

완료 기준:

- mock으로 성공/실패 케이스 검증

## M1. User and Vocabulary Loop

### M1-T1. Bot Command Router

Owner: Bot UX Worker

작업:

- grammY bootstrap
- /start
- /help

완료 기준:

- 새 사용자와 기존 사용자 응답 분기

### M1-T2. User and Settings Upsert

Owner: Architecture Worker

작업:

- user 생성
- default settings 생성
- transaction 처리

완료 기준:

- /start 반복 호출에도 중복 없음

### M1-T3. Vocabulary Add/List

Owner: Bot UX Worker

작업:

- /add parser
- /list
- 중복 단어 메시지
- archived 제외

완료 기준:

- 같은 user 같은 term 중복 방지
- 다른 user 같은 term 허용

### M1-T4. Today Skeleton and Pause

Owner: Bot UX Worker

작업:

- /today skeleton
- /pause
- /resume

완료 기준:

- daily state가 없어도 에러 없이 응답
- pause/resume이 user status를 바꿈

## M2. Schedule Planner

### M2-T1. Batch Size and Slot Calculator

Owner: Scheduler Worker

작업:

- batch size 3~8
- max pings/day
- min interval 90분
- allowed window slot

완료 기준:

- 기본값 N/day 10, max pings 2 -> 5개씩 2 batch

### M2-T2. Planner Dry Run

Owner: Scheduler Worker

작업:

- dry-run CLI/script
- 사람이 읽을 수 있는 output

완료 기준:

- 오늘 몇 번, 몇 개씩, 몇 시쯤 보낼지 표시

### M2-T3. Batch Persistence

Owner: Scheduler Worker

작업:

- exposure_batches 생성
- idempotency_key
- 중복 planner 실행 방지

완료 기준:

- 같은 날짜 planner 재실행에도 batch 중복 없음

## M3. Exposure Sender

### M3-T1. Due Batch Locking

Owner: Scheduler Worker

작업:

- due batch 조회
- atomic status transition
- sent 재처리 금지

완료 기준:

- 같은 batch를 두 번 처리해도 send는 한 번

### M3-T2. Exposure Message and Events

Owner: Bot UX Worker

작업:

- Exposure 메시지 템플릿
- 가벼운 Review CTA
- exposure_events 기록

완료 기준:

- 메시지당 단어 최대 8개
- UX 금지 표현 없음

### M3-T3. Failure Handling

Owner: Scheduler Worker

작업:

- attempt_count
- last_error
- bot blocked/rate limit/network timeout 구분

완료 기준:

- 실패와 성공 상태가 섞이지 않음

## M4. Review Session

### M4-T1. Review Session State Machine

Owner: Review Worker

작업:

- active/completed/abandoned/expired
- expires_at
- last_interaction_at

완료 기준:

- 만료 세션 callback 안전 처리

### M4-T2. Review Commands and Callback

Owner: Review Worker

작업:

- /review
- ex:r:<batchId>
- rv:a / rv:h callback

완료 기준:

- callback data가 짧고 DB 상태를 다시 읽음

### M4-T3. Review Answer Persistence

Owner: Review Worker

작업:

- result 저장
- hint_used
- response_time_ms
- 중복 answer 방지

완료 기준:

- 중복 클릭에도 answer 1건

## M5. Carryover and Backlog

### M5-T1. Daily State Writer

Owner: Scheduler Worker

작업:

- daily_learning_states 생성/갱신
- local date unique

완료 기준:

- 하루 하나의 daily state

### M5-T2. Priority Selector

Owner: Scheduler Worker

작업:

- carryover
- 약한 단어
- 신규 단어
- 장기 미노출 단어

완료 기준:

- 다음 planner 후보 순서에 반영

### M5-T3. Backlog Cap and Today Summary

Owner: Bot UX Worker

작업:

- 적극 이월 오늘 목표 2배 제한
- backlog 분리
- /today 문구 보강

완료 기준:

- 사용자에게 죄책감 주는 표현 없음

## M6. Pilot Readiness

### M6-T1. 7-Day Simulation

Owner: Verification Agent

작업:

- seed vocabulary 20~40개
- 7일 노출/리뷰/carryover 시뮬레이션

완료 기준:

- backlog 폭주 없음

### M6-T2. Metrics and Admin Notes

Owner: Verification Agent

작업:

- delivery rate
- review start rate
- active days
- carryover stability

완료 기준:

- 파일럿 결과를 요약할 수 있음

### M6-T3. Local Runbook

Owner: Main Integrator

작업:

- 로컬 실행 가이드
- 검증 순서
- 파일럿 안내

완료 기준:

- 새 환경에서 재현 가능
