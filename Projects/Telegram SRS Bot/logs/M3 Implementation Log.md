# M3 Implementation Log

Status: in-progress

## 2026-06-12

M3 Exposure Sender 작업을 시작했다.

## 완료한 작업

- Exposure message formatter 작성
- Exposure sender repository interface 작성
- Exposure sender orchestration 작성
- in-memory sender repository test double 작성
- send success/failure 기록 contract 작성
- lock owner 기반 record guard 작성
- paused user 제외 contract 작성
- M3 exposure sender/message test skeleton 작성

## 생성한 주요 파일

- `src/exposure/message.ts`
- `src/exposure/sender-types.ts`
- `src/exposure/sender-repository.ts`
- `src/exposure/in-memory-sender-repository.ts`
- `src/exposure/sender.ts`
- `tests/exposure/message.test.ts`
- `tests/exposure/sender.test.ts`

## 반영한 검증 리뷰

### Sender Locking

- due 조회와 claim을 분리하지 않고 `claimNextDueBatch` contract로 묶었다.
- `scheduled`, due, active user인 batch만 claim한다.
- claim된 batch는 `sending` 상태가 되고 `lockOwner`를 가진다.
- `markBatchSent`와 `markBatchFailed`는 lock owner가 맞을 때만 기록한다.
- M3에서 `failed`는 terminal로 둔다. 자동 재시도는 `next_attempt_at` 같은 contract가 생긴 뒤 다룬다.
- 반복 실행 시 이미 `sent`, `failed`, `sending`인 batch는 다시 send하지 않는다.

### Exposure Message UX

- 메시지당 단어는 1~8개로 제한한다.
- 기본 포맷은 `오늘의 단어 N개`와 번호 목록이다.
- Exposure 메시지에는 반응시간, 점수, 정답률을 요구하지 않는다.
- CTA는 `[3개만 점검] [오늘은 읽기만]`으로 둔다.
- 사용자-facing 메시지에서 "실패", "밀림", "미처리", "복습 시작" 같은 표현을 피한다.

## 아직 검증하지 못한 것

현재 로컬 환경에서 `node`와 `npm`이 PATH에 없다.
따라서 아래 명령은 아직 실행하지 못했다.

- `npm install`
- `npm run build`
- `npm test`

## 다음 작업

1. Node.js/npm 런타임을 사용할 수 있게 한다.
2. M0~M3 테스트를 실행한다.
3. Prisma adapter로 `claimNextDueBatch`를 atomic update/transaction 기반으로 구현한다.
4. Exposure events persistence를 실제 DB에 연결한다.
5. M4 Review Session으로 넘어간다.
