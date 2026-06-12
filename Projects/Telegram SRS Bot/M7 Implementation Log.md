# M7 Implementation Log

Status: in-progress

## 2026-06-12

MVP persistence slice 작업을 시작했다.

## 목표

`/start -> /add -> /list -> /today -> /pause -> /resume` 기본 명령 흐름을 in-memory repository가 아니라 Prisma/PostgreSQL adapter로 실행할 수 있게 한다.

## 완료한 작업

- Prisma client factory 작성
- `PrismaUserRepository` 작성
- `PrismaVocabularyRepository` 작성
- `main.ts`를 실제 grammY bot + Prisma repository composition으로 연결
- M7 persistence runbook 작성
- 멀티에이전트 검토로 user/vocabulary adapter 우선순위 확인

## 생성한 주요 파일

- `src/prisma/client.ts`
- `src/repositories/prisma-repositories.ts`
- `src/app.ts`
- `docs/m7-persistence-runbook.md`

## 구현 기준

- `ensureUserWithSettings`는 user와 settings를 함께 생성한다.
- 기존 user에 settings가 없으면 기본 settings를 보강한다.
- Telegram user id는 string으로 저장한다.
- optional domain field는 DB `null`을 그대로 넘기지 않고 값이 있을 때만 포함한다.
- vocabulary 중복 기준은 `userId + normalizedTerm`이다.
- duplicate race는 Prisma `P2002` 후 기존 row 재조회로 처리한다.
- `/today`는 `daily_learning_states`가 없어도 기본값/0값으로 응답한다.

## 멀티에이전트 검토 반영

- User + Vocabulary adapter가 가장 낮은 리스크로 실제 사용자 persistence를 여는 첫 slice라는 결론을 반영했다.
- Planner/Sender adapter 전에는 planned batch item 저장 방식 결정이 필요하다는 리스크를 기록했다.
- Review adapter 전에는 session item ordering과 hint/first-interaction persistence gap을 해결해야 한다.

## 아직 검증하지 못한 것

현재 로컬 환경에서 `node`와 `npm`이 PATH에 없다.
따라서 아래 명령은 아직 실행하지 못했다.

- `npm run prisma:generate`
- `npm run build`
- `npm test`
- `npm run prisma:migrate`
- Telegram sandbox 실행

## 다음 작업

1. Node.js/npm 런타임을 사용할 수 있게 한다.
2. Prisma generate/build/test/migrate를 실행한다.
3. User/Vocabulary adapter integration test를 추가한다.
4. Planner adapter 전에 planned batch item persistence 결정을 내린다.
