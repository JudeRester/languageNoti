# M1 Implementation Log

Status: in-progress

## 2026-06-12

M1 User and Vocabulary Loop 작업을 시작했다.

## 완료한 작업

- command service skeleton 작성
- grammY bot command router skeleton 작성
- user repository interface 작성
- vocabulary repository interface 작성
- in-memory repository test double 작성
- `/start`, `/help`, `/add`, `/list`, `/today`, `/pause`, `/resume` command service 작성
- `/add word - meaning` parser 작성
- M1 command service test skeleton 작성

## 생성한 주요 파일

- `src/domain/defaults.ts`
- `src/domain/types.ts`
- `src/repositories/user-repository.ts`
- `src/repositories/vocabulary-repository.ts`
- `src/repositories/in-memory-repositories.ts`
- `src/bot/command-service.ts`
- `src/bot/messages.ts`
- `src/bot/parse-add-command.ts`
- `src/bot/grammy-bot.ts`
- `tests/bot/parse-add-command.test.ts`
- `tests/bot/command-service.test.ts`

## 반영한 검증 리뷰

### Command UX

- M1은 등록, 목록, 오늘 상태, pause/resume만 다룬다.
- streak, 달성률, 실패/밀림/미처리 표현은 쓰지 않는다.
- `/today`는 daily state가 없어도 기본 skeleton으로 응답한다.
- `/pause`와 `/resume`은 가볍고 되돌릴 수 있는 톤으로 작성한다.

### Repository Contract

- command handler가 Prisma에 직접 의존하지 않도록 repository interface를 먼저 뒀다.
- `/start`는 `ensureUserWithSettings` 유스케이스로 둔다.
- `/add` 중복 처리는 repository의 원자적 contract로 둔다.
- 중복 단어 기준을 `normalizedTerm`으로 명확히 하기 위해 Prisma schema에 `normalized_term`을 추가했다.
- in-memory repository로 Prisma generate 전에도 command service를 검증할 수 있게 했다.

## 아직 검증하지 못한 것

현재 로컬 환경에서 `node`와 `npm`이 PATH에 없다.
따라서 아래 명령은 아직 실행하지 못했다.

- `npm install`
- `npm run build`
- `npm test`

## 다음 작업

1. Node.js/npm 런타임을 사용할 수 있게 한다.
2. M0/M1 테스트를 실행한다.
3. Prisma adapter를 붙여 repository interface를 실제 DB에 연결한다.
4. M2 Schedule Planner로 넘어간다.
