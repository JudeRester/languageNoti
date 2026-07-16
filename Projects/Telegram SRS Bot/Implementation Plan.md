# Implementation Plan

Status: draft

## 원칙

AI 없이 먼저 텔레그램 봇의 핵심 학습 루프를 만든다.

우선순위는 다음과 같다.

1. 단어를 저장할 수 있다.
2. 사용자가 학습 설정을 바꿀 수 있다.
3. 봇이 정해진 시간대에 단어를 보낸다.
4. Review는 사용자가 원할 때만 시작한다.
5. 못 본 단어는 다음 계획에 반영된다.

## Phase 0: 프로젝트 뼈대

- 기술 스택 결정
- Telegram Bot API 연결
- 환경 변수 구성
- DB 연결
- 기본 health check

### 추천 스택

- Backend: Node.js + TypeScript
- Bot framework: grammY
- DB: PostgreSQL
- ORM: Prisma
- Test runner: Vitest
- Operator environment: Linux + Bash 5+
- DB runtime: PostgreSQL 16 through `DATABASE_URL`
- Local DB convenience: Docker Compose is optional
- Scheduler: 미확정. DB 기반 due batch claim/send/record 경로를 먼저 검증한 뒤 trigger를 고른다.

스택 결정 근거와 대안 보류 기준은 [[Technical Architecture]]를 기준으로 한다.
Telegraf, SQLite, 웹 대시보드 우선 접근, AI-first 접근은 v0.1에서는 보류한다.

## Phase 1: Bot 기본 명령

- /start
- /help
- /settings
- /add
- /list
- /today
- /review
- /pause
- /resume

완료 기준:

- 사용자가 봇과 대화할 수 있다.
- 사용자 레코드와 기본 설정이 생성된다.
- 단어를 추가하고 목록을 볼 수 있다.

## Phase 2: Exposure 발송

- 하루 계획 생성
- batch 계산
- 허용 시간대 검증
- max pings/day 제한
- 메시지당 최대 8개 제한
- 발송 기록 저장

완료 기준:

- 사용자의 설정에 따라 오늘 보낼 단어 묶음이 생성된다.
- 허용 시간대 밖에서는 발송하지 않는다.
- 발송 기록이 exposure_events에 남는다.

## Phase 3: Review 세션

- /review로 세션 시작
- Exposure 메시지 버튼으로 세션 시작
- "알고 있음/헷갈림/모름" 기록
- 반응시간 기록
- 세션 종료

완료 기준:

- Review에서만 반응시간이 측정된다.
- Review 결과가 다음 선별 우선순위에 반영될 수 있다.

## Phase 4: Carryover와 Backlog

- 당일 미처리 단어 계산
- carryover 생성
- 적극 이월 상한 적용
- backlog 분리
- /today에서 상태 표시

완료 기준:

- 목표량을 못 채운 날에도 다음 날 계획이 폭주하지 않는다.
- 사용자는 누적 상태를 확인할 수 있다.

## Phase 5: 운영 편의

- 에러 로깅
- 관리자용 간단 통계
- 사용자별 알림 일시정지
- 알림 실패 재시도

## v0.1 완료 기준

- 최소 1명의 사용자가 일주일 동안 매일 단어 노출을 받을 수 있다.
- 알림이 허용 시간대와 횟수 제한을 지킨다.
- Review는 강제되지 않는다.
- carryover/backlog가 폭주하지 않는다.
- AI 없이도 학습 루프가 성립한다.
