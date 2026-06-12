# M6 Pilot Runbook

Status: draft

## Goal

Verify that one user can use the Telegram SRS bot for seven days without the learning loop turning into pressure or notification noise.

## Expected Evidence

- M0~M5 tests pass.
- 7-day simulation report exists.
- Daily exposure delivery rate can be calculated.
- Exposure completion proxy can be calculated.
- Review start rate can be calculated.
- Review answer completion rate can be calculated.
- Carryover stability can be calculated.
- No duplicate send is observed in sender tests.
- No allowed-window, max-pings/day, or duplicate-send violation is reported.
- User-facing copy avoids pressure words.

## Local Verification

```powershell
npm install
npm run build
npm test
```

The current workspace environment does not expose Node.js/npm, so these commands are pending until the runtime is available.

## Environment Verification

- `BOT_TOKEN` is present and points to the pilot bot.
- `DATABASE_URL` points to the intended pilot database.
- Default timezone is `Asia/Seoul` unless the pilot user changes it.
- Allowed window is valid and does not cross midnight in v0.1.
- `maxPingsPerDay` and `minPingIntervalMinutes` create at least one available send slot.
- Missing or malformed required env vars fail startup before any send attempt.

## Database Rehearsal

Clean DB:

- Run migration.
- Create one pilot user and seed 20~40 vocabulary items.
- Run Day 0 to Day 7 simulation.
- Confirm daily states and exposure/review events can be summarized.

Dirty DB:

- Restart with existing `scheduled`, `sent`, `failed`, and active/expired `review_sessions`.
- Confirm already sent batches are not sent again.
- Confirm failed batches keep `attemptCount` and `lastError` evidence.
- Confirm expired/completed review callbacks do not create duplicate answers.

## Pilot User Script

Day 0:

```text
/start
/add inevitable - 피할 수 없는
/add subtle - 미묘한
/add maintain - 유지하다
/list
/today
```

Daily:

- Read exposure messages.
- Optionally use `3개만 점검`.
- Use `/today` once at the end of the day.
- Use `/pause` and `/resume` if notifications feel too frequent.

## Pilot User Guide

```text
이 봇은 단어를 외우게 하는 봇이 아니라, 하루에 몇 번 짧게 읽을 단어를 보내주는 실험용 봇이에요.

7일 동안 편하게 써보고, 부담되면 언제든 /pause 해도 됩니다.
단어를 다 외우지 않아도 괜찮고, 알림을 읽기만 해도 기록됩니다.

사용할 명령어:
- /add 단어 뜻: 새 단어 추가
- /today: 오늘 상태 보기
- /review: 가볍게 확인하기
- /pause: 잠시 멈추기
- /resume: 다시 시작하기

저장되는 데이터:
Telegram ID, 등록한 단어와 뜻, 발송 로그, 버튼 클릭/리뷰 결과가 저장됩니다.
중단을 원하면 /pause를 쓰고, 데이터 삭제가 필요하면 운영자에게 알려주세요.
```

## Evidence Checklist

- `/start`, `/add`, `/list`, `/today` screenshots or logs
- Exposure message screenshot or log
- Review session screenshot or log
- Duplicate send test result
- Duplicate callback test result
- 7 daily state snapshots
- 7-day simulation output
- Final metric summary
- Environment validation result
- Clean DB rehearsal result
- Dirty DB restart rehearsal result
- Failed/blocked/rate-limited send sample
- Pilot user guide sent to the user
- Data export/delete decision after pilot ends

## Operational Log Fields

- `user_id`, `learning_date`, timezone
- planned/sent/skipped/failed batch count
- send result: success, failed, blocked, rate_limited
- skip reason: outside window, max pings exceeded, min interval, paused, already sent
- idempotency key and batch status transition
- Telegram `message_id`
- review started/completed/abandoned/expired count
- known/unsure/unknown count
- carryover count, backlog count, next-day selected count
- `/pause`, `/resume`, settings change events
- message template name or version

## Failure Recovery Checks

- DB connection failure: stop sending, keep process unhealthy, retry only after connection is restored.
- Telegram blocked/rate limited: record send failure and do not loop-send the same batch.
- Bot restart: claim only `scheduled` due batches and never resend `sent` batches.
- Duplicate send suspicion: check idempotency key, batch status transition, and Telegram `message_id`.
- Pause day: send count must be 0; resume must not create sudden notification pressure.

## Pressure Words To Avoid

- 실패
- 밀림
- 미처리
- 목표 미달
- 남은 복습
- 처리해야 할
- backlog
- carryover

## Pilot Completion Criteria

- The user receives exposure messages on at least 4 of 7 days.
- There are 0 sends outside the allowed window.
- There are 0 duplicate Telegram messages for the same batch.
- There are 0 max pings/day violations.
- Review is only recorded after explicit user action.
- Carryover/backlog does not grow for three consecutive active days.
- Final backlog is no more than initial backlog plus one daily target.
- Maximum backlog is no more than twice the daily target.
