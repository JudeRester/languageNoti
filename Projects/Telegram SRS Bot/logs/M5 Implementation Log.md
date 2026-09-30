# M5 Implementation Log

Status: in-progress

## 2026-06-12

M5 Carryover and Backlog 작업을 시작했다.

## 완료한 작업

- priority selector pure function 작성
- carryover/backlog type 정의
- daily state summary builder 작성
- carryover/backlog 사용자 메시지 formatter 작성
- in-memory carryover repository test double 작성
- M5 priority/message test skeleton 작성

## 생성한 주요 파일

- `src/carryover/types.ts`
- `src/carryover/priority-selector.ts`
- `src/carryover/messages.ts`
- `src/carryover/in-memory-carryover-repository.ts`
- `tests/carryover/priority-selector.test.ts`
- `tests/carryover/messages.test.ts`

## 반영한 검증 리뷰

### Priority Selector

- M2 planner는 정렬된 candidates를 받아 batch만 자르는 역할로 유지한다.
- M5 selector는 그 앞단에서 다음 노출 후보 순서를 만든다.
- 우선순위는 carryover -> 약한 단어 -> 신규 단어 -> 장기 미노출 단어다.
- 동일 단어가 여러 bucket에 걸리면 가장 높은 bucket만 적용하고 dedupe한다.
- `unknown` review signal은 `unsure`보다 우선한다.
- 신규 단어는 `lastExposedAt`이 없는 단어로 본다.
- 장기 미노출 단어는 `lastExposedAt`이 오래된 순서로 둔다.

### Carryover / Backlog

- 적극 이월 상한은 `dailyTargetCount * 2`다.
- ranked queue를 `todayCandidates`, `activeCarryoverCandidates`, `backlogCandidates`로 나눈다.
- `candidates`는 M2 planner에 바로 넣을 수 있도록 `todayCandidates` alias로 둔다.
- backlog는 버린 단어가 아니라 오늘 적극적으로 끌고 가지 않는 대기열이다.

### UX

- 사용자-facing 메시지에서 `carryover`, `backlog`를 직접 쓰지 않는다.
- carryover는 `다음에 다시 보여줄 단어`로 표현한다.
- backlog는 `천천히 이어볼 단어`로 표현한다.
- backlog가 0이면 관련 label을 숨긴다.
- 목표 조정은 실패가 아니라 속도와 알림을 맞추는 문제로 표현한다.

## 현재 한계

- 현재 `daily_learning_states`는 count만 저장한다.
- 실제 carryover/backlog item identity를 영속적으로 재현하려면 별도 item-level 저장소가 필요하다.
- skeleton 단계에서는 carryover item list를 input으로 받고, 실제 DB adapter에서 item-level source를 결정한다.
- pause 상태에서 carryover/backlog가 폭증하지 않도록 실제 planner integration에서 추가 guard가 필요하다.

## 아직 검증하지 못한 것

현재 로컬 환경에서 `node`와 `npm`이 PATH에 없다.
따라서 아래 명령은 아직 실행하지 못했다.

- `npm install`
- `npm run build`
- `npm test`

## 다음 작업

1. Node.js/npm 런타임을 사용할 수 있게 한다.
2. M0~M5 테스트를 실행한다.
3. Prisma adapter로 daily state와 carryover source를 실제 DB에 연결한다.
4. M6 7-day simulation과 local runbook을 작성한다.
