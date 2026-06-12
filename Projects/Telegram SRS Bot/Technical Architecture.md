# Technical Architecture

Status: draft

## 추천 스택

- Runtime: Node.js
- Language: TypeScript
- Bot framework: grammY
- Database: PostgreSQL
- ORM: Prisma
- Test runner: Vitest
- Dev runner: tsx
- Scheduler trigger: undecided; node-cron is a candidate

## 핵심 원칙

Scheduler는 실행 트리거일 뿐이다.
실제 발송 상태, 중복 방지, 실패 기록은 DB가 담당한다.

## 시간 모델

- user.timezone은 IANA timezone 문자열로 저장한다.
- scheduled_for는 UTC timestamp로 저장한다.
- learning_date는 사용자 timezone 기준 local date로 저장한다.
- v0.1에서는 자정을 넘는 허용 시간대를 지원하지 않는다.

## 발송 모델

1. Planner가 exposure_batches를 만든다.
2. Sender가 due batch를 조회한다.
3. Sender가 batch를 locked/sending 상태로 전환한다.
4. Telegram send를 호출한다.
5. 성공하면 sent 상태와 telegram_message_id를 저장한다.
6. 실패하면 attempt_count와 last_error를 저장한다.

## Idempotency

같은 batch는 한 번만 발송되어야 한다.

필수 필드:

- idempotency_key
- status
- locked_at
- lock_owner
- attempt_count
- last_error

추천 unique:

- exposure_batches.idempotency_key
- daily_learning_states.user_id + learning_date
- review_answers.review_session_id + sequence
- vocabulary_items.user_id + term

## Telegram Callback

callback data는 짧은 식별자만 담는다.

예시:

```text
rv:a:<sessionId>:<seq>:known
rv:h:<sessionId>:<seq>
ex:r:<batchId>
```

처리 원칙:

- 오래된 callback은 안전하게 무시한다.
- completed/abandoned/expired session callback은 "이미 끝난 복습"으로 응답한다.
- 중복 클릭은 DB unique constraint와 transaction으로 막는다.
- message edit 실패는 핵심 상태 저장 실패와 분리한다.

## 최소 테스트

- 같은 사용자 같은 term 중복 방지
- 같은 날짜 daily state 중복 방지
- 같은 review answer 중복 방지
- 스케줄 계산: Asia/Seoul, 09:00~21:00, max pings 2, min interval 90분
- 날짜 경계: 23:59, 00:01, UTC와 local date 차이
- 같은 cron 두 번 실행 시 batch 중복 발송 방지
- Telegram send 실패, bot blocked, rate limit
- 오래된 callback, 중복 callback, 완료된 session callback
- 1주일 시뮬레이션
