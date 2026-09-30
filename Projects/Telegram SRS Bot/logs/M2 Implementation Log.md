# M2 Implementation Log

Status: in-progress

## 2026-06-12

M2 Schedule Planner 작업을 시작했다.

## 완료한 작업

- schedule planner pure function 작성
- batch size 계산 작성
- deterministic scheduled slot 계산 작성
- carryover candidate 분리 작성
- dry-run description 작성
- exposure planner repository interface 작성
- in-memory planner repository test double 작성
- M2 planner test skeleton 작성

## 생성한 주요 파일

- `src/scheduler/planner.ts`
- `src/scheduler/planner-repository.ts`
- `src/scheduler/in-memory-planner-repository.ts`
- `tests/scheduler/planner.test.ts`

## 반영한 검증 리뷰

- M2 planner는 DB/Telegram을 모르는 pure function으로 둔다.
- 후보 단어는 이미 우선순위가 정렬된 것으로 보고, planner는 순서를 보존한다.
- 기본값 기준 N/day 10, max pings 2, window 09:00~21:00이면 5개씩 2 batch를 만든다.
- batch size는 `ceil(target / maxPings)`를 3~8 범위로 clamp한다.
- max pings와 window/min interval로 effective ping count를 계산한다.
- 대량 목표에서 capacity를 초과한 후보는 carryover candidate로 분리한다.
- backlog 확정은 M5로 미룬다.
- scheduled_for는 UTC `Date`로 출력하고, dry-run을 위해 `scheduledLocalTime`도 함께 둔다.
- 같은 plan을 두 번 persist해도 idempotency key 기준으로 중복 batch를 만들지 않는 repository contract를 둔다.

## 아직 검증하지 못한 것

현재 로컬 환경에서 `node`와 `npm`이 PATH에 없다.
따라서 아래 명령은 아직 실행하지 못했다.

- `npm install`
- `npm run build`
- `npm test`

## 다음 작업

1. Node.js/npm 런타임을 사용할 수 있게 한다.
2. M0~M2 테스트를 실행한다.
3. Prisma adapter를 붙여 planner persistence를 실제 DB에 연결한다.
4. M3 Exposure Sender로 넘어간다.
