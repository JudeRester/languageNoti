# Validated Roadmap

Status: draft

## 통합 결론

v0.1은 "학습 효율 최적화"가 아니라 "알림 기반 학습 루프가 생활 속에서 작동하는가"를 검증한다.

핵심은 다음 폐루프다.

```text
단어 등록 -> Exposure 발송 -> 선택적 Review -> 결과 기록 -> 다음 발송 우선순위 반영
```

## Phase 0: 기반 잠금

목표:

- 기술 스택과 상태 모델을 잠근다.
- 시간대, 날짜, 중복 발송 방지를 먼저 설계한다.

작업:

- Node.js + TypeScript 확정
- grammY 확정
- Prisma + PostgreSQL 확정
- timezone/date helper 설계
- Telegram send wrapper 설계
- idempotent job 처리 패턴 설계
- Prisma schema 초안 작성

완료 기준:

- DB migration을 실행할 수 있다.
- bot health check가 가능하다.
- 같은 작업이 두 번 실행되어도 중복 처리되지 않는 패턴이 있다.

## Phase 1: 최소 사용자/단어 루프

목표:

사용자가 봇을 시작하고 단어를 저장/조회할 수 있다.

작업:

- /start
- 기본 settings 생성
- /add
- /list
- /today skeleton
- 중복 단어 방지

완료 기준:

- 사용자 생성과 기본 설정 생성이 transaction으로 처리된다.
- 같은 사용자가 같은 term을 중복 등록할 수 없다.
- 단어 목록을 볼 수 있다.

## Phase 2: Schedule Planner

목표:

실제 발송 전에 오늘 보낼 계획을 DB에 만든다.

작업:

- 사용자 local date 계산
- 허용 시간대 슬롯 계산
- batch size 계산
- exposure_batches 생성
- dry-run 모드

완료 기준:

- N/day 10, max pings 2 기준으로 5개 batch 2개가 계획된다.
- 허용 시간대 밖의 batch가 생성되지 않는다.
- 같은 날짜에 planner가 두 번 실행되어도 중복 batch가 생기지 않는다.

## Phase 3: Exposure 발송

목표:

due batch를 찾아 텔레그램으로 단어를 보낸다.

작업:

- due batch 조회
- DB lock 또는 atomic status transition
- Telegram send
- exposure_events 기록
- 실패/재시도 기록
- pause 상태 반영

완료 기준:

- 같은 batch는 한 번만 sent 된다.
- 발송 실패가 last_error와 attempt_count에 남는다.
- exposure 메시지에 가벼운 Review CTA가 붙는다.

## Phase 4: 최소 Review

목표:

사용자가 원할 때만 5개 단어를 가볍게 점검한다.

작업:

- /review
- Exposure 메시지의 "3개만 점검" 또는 "가볍게 확인"
- review_sessions DB 저장
- review_answers 중복 방지
- response_time_ms 측정
- 오래된 callback 처리

완료 기준:

- Review에서만 반응시간이 기록된다.
- 같은 버튼을 여러 번 눌러도 답변은 한 번만 기록된다.
- 완료/만료된 세션 버튼은 안전하게 무시된다.

## Phase 5: Carryover/Backlog

목표:

못 본 단어와 약한 단어를 다음 계획에 자연스럽게 섞는다.

작업:

- daily_learning_states 생성
- carryover 계산
- backlog 분리
- 다음 발송 우선순위 반영
- 목표 조정 제안

완료 기준:

- backlog가 무한히 폭주하지 않는다.
- 사용자 메시지에는 "실패", "밀림", "미처리" 표현을 쓰지 않는다.
- /today에서 읽은 만큼과 다음에 다시 보여줄 단어를 확인할 수 있다.

## Phase 6: 1주일 파일럿

목표:

최소 1명이 7일 동안 실제로 사용한다.

검증:

- Daily Exposure Delivery Rate
- Exposure Completion Proxy
- Review Start Rate
- Carryover Stability
- 7-day Active Days
