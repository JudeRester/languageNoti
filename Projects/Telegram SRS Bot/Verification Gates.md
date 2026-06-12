# Verification Gates

Status: draft

## 목적

MVP 마일스톤을 완료했다고 말하기 전에 필요한 증거를 정의한다.

## M0 Gate

필수 증거:

- 앱이 로컬에서 실행된다.
- 환경 변수 누락 시 명확한 오류가 난다.
- Prisma migration이 성공한다.
- 핵심 unique constraint가 실제로 동작한다.
  - users.telegram_user_id
  - vocabulary_items.user_id + term
  - exposure_batches.idempotency_key
  - daily_learning_states.user_id + learning_date
  - review_answers.review_session_id + sequence
- timezone/date helper 테스트가 통과한다.
- Telegram send wrapper가 success/failed/blocked/rate_limited를 구분한다.
- idempotency key 규칙이 테스트되거나 문서화되어 있다.

수동 확인:

- README 또는 실행 가이드로 로컬 실행 가능
- bot token 없이도 health check 또는 테스트 실행 가능

## M1 Gate

필수 증거:

- /start가 user와 settings를 생성한다.
- /add가 단어를 저장한다.
- 같은 user의 같은 term 중복 등록이 막힌다.
- /list는 active 단어만 보여준다.
- /today skeleton이 응답한다.
- /pause와 /resume이 user status를 바꾼다.
- /start를 여러 번 호출해도 user/settings가 중복되지 않는다.
- 다른 사용자는 같은 term을 각각 등록할 수 있다.

수동 확인:

- Telegram 또는 mock update로 기본 명령어 흐름 확인

## M2 Gate

필수 증거:

- planner dry-run 결과가 deterministic하게 확인된다.
- N/day 10, max pings 2, 09:00~21:00에서 batch 2개가 생성된다.
- batch size는 3~8 범위를 지킨다.
- 같은 날짜 planner 재실행 시 중복 batch가 생기지 않는다.
- 단어 부족 케이스가 안전하게 처리된다.
- N/day 10, max pings 3 기준으로 batch size 4, 최대 3회 이내로 계획된다.
- N/day 30, max pings 3 기준으로 24개까지만 계획되고 6개는 carryover 후보가 된다.
- 슬롯 간격이 90분보다 짧으면 발송 횟수를 줄인다.

수동 확인:

- planner output을 사람이 읽을 수 있게 출력한다.

## M3 Gate

필수 증거:

- due batch만 발송 대상으로 잡힌다.
- 같은 batch를 두 번 처리해도 한 번만 sent 된다.
- 성공 시 telegram_message_id가 저장된다.
- 실패 시 attempt_count와 last_error가 저장된다.
- pause user는 발송하지 않는다.
- 허용 시간대 밖, max pings/day 초과, 최근 알림 후 90분 미만이면 발송하지 않는다.
- Exposure에서는 response_time_ms가 기록되지 않는다.

수동 확인:

- Telegram mock 또는 실제 테스트 chat에 Exposure 메시지 1회 발송
- 메시지 문구가 UX Message Guide와 일치

## M4 Gate

필수 증거:

- /review로 기본 5문항 세션이 생성된다.
- Review에서만 response_time_ms가 기록된다.
- 중복 callback이 answer를 중복 생성하지 않는다.
- completed/expired session callback이 안전하게 처리된다.
- result가 known/unsure/unknown 중 하나로 저장된다.
- "뜻 보기" 중복 클릭은 response time 최초 1회만 기록한다.
- message edit 실패가 answer 저장 실패로 이어지지 않는다.

수동 확인:

- hint -> answer 흐름
- answer 후 중복 클릭
- 완료된 세션 버튼 클릭

## M5 Gate

필수 증거:

- daily_learning_states가 user local date 기준으로 생성된다.
- 오늘 안 본 단어가 다음 계획 후보에 들어간다.
- 적극 이월은 오늘 목표의 2배 이하로 제한된다.
- backlog가 별도 수치로 분리된다.
- /today에 사용자 친화적 문구로 표시된다.
- pause 상태일 때 carryover/backlog가 이상하게 폭증하지 않는다.

수동 확인:

- 목표 미달일 때 "실패", "밀림", "미처리" 표현이 보이지 않는다.

## M6 Gate

필수 증거:

- 7일 시뮬레이션 결과가 있다.
- 주요 이벤트가 기록된다.
- MVP metric을 계산할 수 있다.
- 로컬 실행/운영 가이드가 있다.
- 파일럿 사용자용 안내 문구가 있다.
- 허용 시간대 밖 발송 0건을 확인한다.
- max pings/day 초과 0건을 확인한다.
- 중복 Telegram 메시지 0건을 확인한다.

수동 확인:

- 새 사용자 기준 Day 0 -> Day 7 흐름 리허설

## MVP 완료 Audit

MVP 완료 전 반드시 확인:

- 단어 등록에서 Exposure 발송까지 끊기지 않는다.
- Exposure에서 Review 시작까지 끊기지 않는다.
- Review 결과가 다음 후보 우선순위에 반영된다.
- Carryover/Backlog가 다음 계획에 반영된다.
- 중복 발송 방지가 테스트되었다.
- timezone 날짜 경계가 테스트되었다.
- 오래된 callback과 중복 callback이 테스트되었다.
- 사용자 메시지가 부담스럽지 않은 톤을 유지한다.

## 로컬 검증 순서

1. DB 초기화 후 migration 실행
2. seed 데이터 생성: user 1명, 기본 settings, active vocabulary 20~40개
3. DB 제약 테스트 실행: user, term, daily state, batch, answer 중복 방지
4. timezone/date helper 테스트 실행: KST 00:01, KST 23:59, UTC 날짜 차이
5. planner dry-run 실행: 기본값, 큰 목표량, 짧은 허용 시간대, pause user
6. planner 실제 실행 후 exposure_batches, daily_learning_states 확인
7. planner 같은 입력으로 재실행 후 중복 batch 없음 확인
8. Telegram send wrapper mock으로 sender 테스트: 성공, 실패, blocked, rate limit
9. sender를 같은 due batch에 대해 연속 2회 실행
10. 가능하면 sender 동시 실행 시뮬레이션으로 Telegram send 1회만 호출되는지 확인
11. 실제 Telegram sandbox 사용자로 /start, /add, /list, /today 수동 검증
12. due batch 하나를 실제 발송하고 Telegram 메시지와 DB 기록 확인
13. Review 세션 수동 검증: CTA 시작, 뜻 보기, 결과 선택, 종료
14. callback 재클릭 검증: 같은 버튼 여러 번, 완료 후 버튼, 오래된 버튼
15. carryover/backlog 계산 실행 후 /today 표시 확인
16. 하루 경계 시뮬레이션: 전날 미처리 항목이 다음 local date 계획에 반영되는지 확인
17. 앱 재시작 후 진행 중 session, scheduled batch, sent batch 상태 유지 확인

## MVP 완료 증거 목록

- migration 성공 로그
- 핵심 unique 제약 테스트 통과 결과
- planner dry-run 결과: 기본값 기준 batch 2개, 각 5단어
- 같은 planner 재실행 후 batch 수가 증가하지 않았다는 DB 확인
- sender 반복 또는 동시 실행 후 Telegram 메시지가 1회만 발송된 증거
- exposure_batches, exposure_events DB row 샘플
- Telegram send 실패 케이스의 attempt_count, last_error 샘플
- /start, /add, /list, /today 실제 Telegram 캡처 또는 로그
- Exposure 메시지 실제 캡처 또는 로그: 최대 8개 이하 단어와 가벼운 Review CTA 포함
- /review 또는 CTA 시작 후 review_sessions, review_answers 저장 샘플
- 중복 callback 클릭 후 answer가 1건만 남은 DB 확인
- completed/expired callback 처리 캡처 또는 로그
- timezone 경계 테스트 결과
- carryover/backlog 계산 전후 DB 샘플
- 7일 파일럿 요약: 발송률, Review 시작률, active days, carryover 안정성
- 허용 시간대 밖 발송 0건, max pings/day 초과 0건, 중복 발송 0건 운영 로그
