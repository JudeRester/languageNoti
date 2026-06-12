# Risk Register

Status: active

## R1. 알림 피로

위험:

봇이 매일 숙제처럼 느껴져 사용자가 알림을 끄거나 봇을 차단할 수 있다.

대응:

- 기본 Max pings/day는 2
- 기본 batch는 보통 5개
- Review는 선택적
- "오늘 쉬기", "이번 주 쉬엄쉬엄" 제공

## R2. Review 강제감

위험:

Exposure가 Review 압박으로 변하면 Anki 피로가 재현된다.

대응:

- Exposure의 기본 행동은 읽고 끝
- Review 버튼은 가벼운 보조 CTA
- 기본 Review 문항은 5개

## R3. 중복 발송

위험:

cron 재실행, 서버 재시작, 수동 재시도 때문에 같은 batch가 두 번 발송될 수 있다.

대응:

- exposure_batches.idempotency_key unique
- DB transaction 기반 상태 전환
- sent 상태 batch 재발송 금지

## R4. 날짜 경계 오류

위험:

서버 UTC 날짜와 사용자 local date가 달라 carryover와 today 상태가 틀어질 수 있다.

대응:

- user.timezone 저장
- learning_date는 사용자 local date
- scheduled_for는 UTC timestamp
- 날짜 경계 테스트 작성

## R5. Callback/Session 꼬임

위험:

오래된 버튼, 중복 클릭, 서버 재시작 때문에 Review 결과가 잘못 기록될 수 있다.

대응:

- review session 상태 DB 저장
- answer unique constraint
- expired/completed session callback 안전 처리

## R6. Backlog 죄책감

위험:

쌓인 단어가 사용자에게 빚처럼 느껴져 이탈을 유발한다.

대응:

- 사용자 메시지에서 "밀림", "실패", "미처리" 금지
- "다음에 다시 보여줄 단어"로 표현
- 목표 조정 제안을 부드럽게 제공

## R7. 범위 확장

위험:

AI, 고급 SRS, 통계, 대시보드가 v0.1 범위를 잠식한다.

대응:

- AI는 v0.1 이후 재검토
- v0.1은 폐루프 검증에 집중
- Post-v0.1 backlog로 분리

## R8. Stale Sending Lock

위험:

Telegram 발송 성공 후 DB 기록 전에 프로세스가 죽으면 batch가 `sending` 상태로 남을 수 있다.
반대로 실제 발송 여부가 불명확한 상태에서 자동 회수하면 중복 메시지를 보낼 수 있다.

대응:

- v0.1 pilot에서는 stale `sending`을 자동 retry 대상으로 보지 않는다.
- operator가 Telegram evidence와 DB 상태를 확인하기 전에는 reschedule하지 않는다.
- 자세한 기준은 `docs/m33-scheduler-readiness-decision.md`를 따른다.

## R9. Recurring Scheduler Overrun

위험:

반복 스케줄러가 rate limit, 네트워크 오류, 설정 오류 상황에서 계속 실행되면 알림 피로와 중복 발송 위험이 커진다.

대응:

- 1-user pilot 기본 운영은 manual `plan:once` / `send:once`로 둔다.
- recurring trigger는 M33 go criteria를 통과한 뒤에만 켠다.
- 실패가 반복되면 자동 재시도보다 stop/pause/evidence 보존을 우선한다.
