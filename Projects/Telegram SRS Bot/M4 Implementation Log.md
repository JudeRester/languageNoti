# M4 Implementation Log

Status: in-progress

## 2026-06-12

M4 Review Session 작업을 시작했다.

## 완료한 작업

- Review session type 정의
- Review repository interface 작성
- in-memory review repository test double 작성
- Review callback data parser/formatter 작성
- Review message formatter 작성
- Review service skeleton 작성
- hint -> answer -> summary 흐름 작성
- duplicate/stale/expired session 대응 작성
- response time timeout/null 처리 작성
- M4 review test skeleton 작성

## 생성한 주요 파일

- `src/review/review-types.ts`
- `src/review/review-repository.ts`
- `src/review/in-memory-review-repository.ts`
- `src/review/callback-data.ts`
- `src/review/messages.ts`
- `src/review/review-service.ts`
- `tests/review/callback-data.test.ts`
- `tests/review/review-service.test.ts`

## 반영한 검증 리뷰

### State Machine

- 상태 전이는 `active -> completed | abandoned | expired`로 둔다.
- terminal session callback은 저장하지 않고 stale 응답으로 처리한다.
- callback data는 `rv:h:<sessionId>:<seq>`, `rv:a:<sessionId>:<seq>:<result>`, `rv:e:<sessionId>`로 둔다.
- answer 저장은 repository contract에서 session + sequence 기준 중복을 막는다.
- stale sequence는 저장하지 않는다.
- hint는 answer를 만들지 않고, answer 시점에 `hint_used`로 반영한다.
- response time은 첫 interaction, 즉 hint 또는 answer 최초 시각을 기준으로 한다.
- 10분 초과 후 answer는 `response_time_ms = null`로 둔다.

### UX

- Review는 "복습/시험"이 아니라 "가볍게 확인"으로 표현한다.
- 결과 버튼은 `괜찮았어요`, `한 번 더`, `자주 보여줘요`로 둔다.
- 오래된 callback 문구는 `이 확인은 이미 끝났어요. 다음 알림에서 이어갈게요.`로 둔다.
- 세션 요약은 다음 노출에 자연스럽게 반영된다는 톤으로 작성한다.

## 아직 검증하지 못한 것

현재 로컬 환경에서 `node`와 `npm`이 PATH에 없다.
따라서 아래 명령은 아직 실행하지 못했다.

- `npm install`
- `npm run build`
- `npm test`

## 다음 작업

1. Node.js/npm 런타임을 사용할 수 있게 한다.
2. M0~M4 테스트를 실행한다.
3. Prisma adapter로 review session/answer persistence를 실제 DB에 연결한다.
4. M5 Carryover/Backlog로 넘어간다.
