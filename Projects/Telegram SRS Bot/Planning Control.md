# Planning Control

Status: active

## 최종 목표

텔레그램에서 매일 단어를 자연스럽게 보게 만드는 알림 기반 SRS 봇을 만든다.

핵심 루프:

```text
Exposure -> optional Review -> 기록 -> Carryover/Backlog -> 다음 Exposure 계획
```

v0.1의 목적은 정교한 학습 알고리즘을 완성하는 것이 아니다.
앱을 직접 열지 않아도 학습 트리거가 외부에서 발생하고, 사용자가 부담 없이 읽기 노출을 지속할 수 있는지를 검증한다.

## v0.1 완료 정의

- 사용자가 텔레그램 봇을 시작하고 기본 설정을 가진다.
- 사용자가 단어를 추가하고 목록을 볼 수 있다.
- 사용자가 N/day, 허용 시간대, Max pings/day를 조정할 수 있다.
- 봇이 허용 시간대 안에서 batch 단어 알림을 보낸다.
- 메시지당 단어는 최대 8개로 제한된다.
- Review는 사용자가 명시적으로 시작한 경우에만 진행된다.
- Review에서만 반응시간을 측정한다.
- 당일 미처리 항목은 carryover/backlog 정책으로 다음 계획에 반영된다.
- AI 없이도 일주일 이상 학습 루프가 유지된다.

## 현재 추천 작업

### 1. 결정 잠금

구현 전에 다음 기본값을 잠근다.

- 기본 N/day
- 기본 허용 시간대
- 기본 Max pings/day
- 최소 알림 간격
- batch size 계산식
- carryover 적극 이월 상한
- Review 세션 문항 수

### 2. Phase 0 + Phase 1 구현

첫 코드 목표는 봇이 켜지고 단어를 저장/조회하는 상태다.

포함:

- 프로젝트 스캐폴딩
- Telegram Bot Token 로딩
- /start
- /add
- /list
- /settings 조회
- /today 기본 조회
- DB 연결
- users, user_settings, vocabulary_items

### 3. 수동 Exposure 검증

자동 스케줄러를 바로 붙이기 전에 수동 명령으로 Exposure 메시지를 검증한다.

후보:

```text
/debug_exposure
```

검증:

- batch 포맷
- 메시지 길이
- 버튼 UX
- exposure_events 기록
- 오늘 상태 반영

### 4. 자동 스케줄러

수동 Exposure가 안정되면 자동 발송을 붙인다.

검증:

- 허용 시간대
- max pings/day
- 최소 알림 간격
- 중복 발송 방지
- pause 상태

## 다중 에이전트 검증 축

### Product Strategy

질문:

- v0.1 범위가 너무 넓거나 좁지 않은가?
- 반드시 필요한 기능과 제외해야 할 기능은 무엇인가?
- 성공 지표는 무엇으로 볼 것인가?

### Technical Architecture

질문:

- DB 스키마가 Exposure/Review/Carryover를 충분히 표현하는가?
- 스케줄러가 시간대, 중복 발송, 실패 재시도를 다룰 수 있는가?
- Telegram callback/session 처리가 꼬이지 않게 설계되었는가?

### UX / Retention

질문:

- 알림 피로를 어떻게 줄일 것인가?
- Review를 강제하지 않고 어떻게 자연스럽게 유도할 것인가?
- 실패한 날의 carryover/backlog를 죄책감 없이 보여줄 수 있는가?

## 아직 잠기지 않은 결정

| 항목 | 현재 후보 | 추천 방향 |
| --- | --- | --- |
| 기본 N/day | 5, 10, 15 | 10 |
| 기본 허용 시간대 | 09:00~22:00, 09:00~21:00 | 09:00~21:00 |
| 기본 Max pings/day | 2, 3 | 2 |
| 최소 알림 간격 | 60분, 90분, 120분 | 90분 |
| 메시지당 기본 단어 | 4, 5, 자동 | 자동, 보통 5 |
| 메시지당 최대 단어 | 5, 8, 10 | 8 |
| Review 세션 기본 문항 | 3, 5, 10 | 5 |
| Review 세션 최대 문항 | 5, 10 | 10 |
| Carryover 적극 이월 상한 | 오늘 목표 1배, 2배 | 2배 |
| AI | v0.1 포함, 이후 검토 | 이후 검토 |

## 검증 후 통합 결정

### Product

v0.1은 Exposure가 실제로 매일 발송되고, 선택적 Review와 carryover가 다음 발송 계획에 반영되는 폐루프를 닫는 데 집중한다.

### UX

기본값은 학습 의지가 높은 사용자보다 이탈 위험이 높은 사용자를 기준으로 가볍게 잡는다.

- 기본 알림은 하루 2회
- 기본 batch는 보통 5개
- Review 기본 세션은 5개
- "밀림", "실패", "미처리" 같은 표현은 사용자 메시지에서 쓰지 않는다.

### Technical

스케줄러는 단순 타이머로만 쓰고, 실제 발송 상태와 중복 방지는 DB transaction과 idempotency로 처리한다.

- batch row는 중복 처리되어도 한 번만 발송되어야 한다.
- 사용자 local date와 UTC timestamp를 명확히 분리한다.
- review session 상태는 메모리가 아니라 DB에 저장한다.

## 다음 산출물

- [[Validated Roadmap]]
- [[MVP Milestones]]
- [[MVP Task Backlog]]
- [[M0 Implementation Log]]
- [[M1 Implementation Log]]
- [[M2 Implementation Log]]
- [[M3 Implementation Log]]
- [[M4 Implementation Log]]
- [[M5 Implementation Log]]
- [[M6 Implementation Log]]
- [[M7 Implementation Log]]
- [[M8 Implementation Log]]
- [[M9 Implementation Log]]
- [[M10 Implementation Log]]
- [[M11 Implementation Log]]
- [[M12 Implementation Log]]
- [[M13 Implementation Log]]
- [[M14 Implementation Log]]
- [[M15 Implementation Log]]
- [[M16 Implementation Log]]
- [[M17 Implementation Log]]
- [[M18 Implementation Log]]
- [[M19 Implementation Log]]
- [[M20 Implementation Log]]
- [[M21 Implementation Log]]
- [[M22 Implementation Log]]
- [[M23 Implementation Log]]
- [[M24 Implementation Log]]
- [[M25 Implementation Log]]
- [[M26 Implementation Log]]
- [[M27 Implementation Log]]
- [[M28 Implementation Log]]
- [[M29 Implementation Log]]
- [[M30 Implementation Log]]
- [[M31 Implementation Log]]
- [[M32 Implementation Log]]
- [[M33 Implementation Log]]
- [[M34 Implementation Log]]
- [[M35 Implementation Log]]
- [[M36 Implementation Log]]
- [[M37 Implementation Log]]
- [[M38 Implementation Log]]
- [[M39 Implementation Log]]
- [[M40 Implementation Log]]
- [[M41 Implementation Log]]
- [[M42 Implementation Log]]
- [[M43 Implementation Log]]
- [[M44 Implementation Log]]
- [[M45 Implementation Log]]
- [[M46 Implementation Log]]
- [[M47 Implementation Log]]
- [[M48 Implementation Log]]
- [[M49 Implementation Log]]
- [[M50 Implementation Log]]
- [[M51 Implementation Log]]
- [[M52 Implementation Log]]
- [[M53 Implementation Log]]
- [[M54 Implementation Log]]
- [[M55 Implementation Log]]
- [[Agent Work Plan]]
- [[Product Requirements]]
- [[Technical Architecture]]
- [[UX Message Guide]]
- [[Risk Register]]
- [[Event Tracking Spec]]
- [[Verification Gates]]
