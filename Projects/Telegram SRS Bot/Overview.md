# 텔레그램 SRS 단어학습 봇

Status: planning
Version: v0.1
Tags: #side-project #telegram-bot #srs #language-learning

## 한 줄 요약

Anki처럼 사용자가 앱을 열어야 하는 학습 도구가 아니라, 텔레그램 알림을 통해 단어 노출과 복습을 외부 트리거로 제공하는 SRS 기반 단어학습 봇.

## 문제

Anki는 효과적이지만 사용자가 앱을 직접 열어야 한다.
학습 의지가 약하거나 루틴이 끊기면 복습 자체가 발생하지 않는다.

따라서 학습 트리거를 앱 내부가 아니라 알림/메시지 기반으로 외부화할 필요가 있다.

## 벤치마크

- Anki
- 말해보카
- 텔레그램/카카오 알림형 학습 서비스

말해보카의 핵심 참고점:

- 반응시간 기반 난이도 추정
- 힌트 사용 여부
- 오류율 기반 재출제
- 약한 항목 반복 노출

단, 이 프로젝트의 1차 목표는 "평가"가 아니라 "읽기 노출"이다.

## 핵심 방향

### 모드 분리

학습 경험은 두 가지 모드로 나눈다.

- Exposure: 단어를 읽고 노출되는 모드
- Review: 사용자가 응답하고 평가받는 모드

### 반응시간 측정 원칙

반응시간은 Review 세션에서만 측정한다.

Exposure 알림은 사용자가 즉시 확인하지 않을 수 있으므로 반응시간 데이터로 쓰지 않는다.

## 사용자 설정

사용자가 반드시 설정해야 하는 핵심 값:

- N/day: 하루 목표 단어 수
- 허용 시간대: 알림을 받을 시간 범위
- Max pings/day: 하루 최대 알림 횟수

대량 목표, 예를 들어 하루 25~30개 이상을 처리하려면 추가 정책이 필요하다.

- batch size
- 최소 알림 간격
- carryover 정책
- backlog 상한

## 설정 UX

### 1. 직접 입력 모드

고급 사용자를 위한 설정 방식.

사용자가 직접 입력한다.

- N/day
- 허용 시간대
- Max pings/day
- Batch size
- 최소 간격
- 이월 정책

### 2. 목표 기반 모드

일반 사용자를 위한 추천 방식.

사용자가 목표 레벨과 기간을 입력하면 봇이 권장 N/day 범위를 제안한다.

예시:

- "3개월 안에 기초 단어 1000개 노출"
- "6개월 안에 토익 필수 단어 2000개 노출"

사용자는 이후 허용 시간대와 max pings/day만 조정한다.

## 알림 정책

### 기본 원칙

메시지 1회당 단어는 8개를 넘기지 않는다.

이유:

- 인지 부하 증가
- 텔레그램 메시지 스크롤 증가
- "나중에 봐야지"로 이탈 가능성 증가

### 기본값 제안

- Max pings/day: 3
- Batch size: 3~8개
- Exposure 랜덤 발송: 하루 1~3회
- Review 세션: 기본 OFF 또는 가벼운 제안

## Carryover 정책

하루 목표를 채우지 못하면 남은 단어는 다음 날로 이월한다.

우선순위:

1. carryover 처리
2. batch size 소폭 상향
3. 사용자에게 목표 조정 권고

### Backlog 상한

무한 이월은 방지해야 한다.

제안:

- 적극 이월 상한: 오늘 목표의 2배
- 초과분은 backlog로 분리
- backlog가 누적되면 목표 조정 메시지 제공

## Review UX

Review는 사용자가 명시적으로 시작했을 때만 진행한다.

알림 메시지에서 제공할 버튼:

- 복습 시작
- 30분 뒤
- 1시간 뒤
- 오늘 패스

Review 세션에서만 측정하는 데이터:

- 정답 여부
- 반응시간
- 힌트 사용 여부
- 오답 횟수

## AI 활용

AI는 후순위로 둔다.
v0.1에서는 제품의 핵심 루프인 알림, 노출, 수동 복습, 기록, 이월 정책을 먼저 만든다.

AI 활용은 실제 사용 데이터가 쌓인 뒤 다시 판단한다.

### 이후 후보

약한 단어 또는 오답 단어에 대해서만 예문 1개 생성.

이유:

- 비용 제한 가능
- 품질 리스크 낮음
- 사용자 체감 가치 있음

추가 후보:

- 오답 보기 생성
- 단어 뜻/예문 품질 점검
- 중복 단어 탐지
- 레벨 초과 단어 탐지
- 의미 불일치 QA

## MVP 범위

v0.1에서 구현할 기능:

- 텔레그램 봇 기본 명령어
- 단어 등록
- 단어 목록 조회
- 사용자 설정
  - N/day
  - 허용 시간대
  - Max pings/day
- Exposure 알림 발송
- Batch 기반 단어 노출
- Review 세션 수동 시작
- 간단한 결과 기록
- Carryover 처리
- 오늘 학습 상태 조회

## v0.1 제품 루프

1. 사용자가 봇을 시작한다.
2. 목표량과 알림 가능 시간대를 설정한다.
3. 단어를 등록한다.
4. 봇이 하루 목표량을 batch로 쪼개 허용 시간대 안에 보낸다.
5. 사용자는 메시지를 읽고 넘어가거나 Review를 수동으로 시작한다.
6. 봇은 노출/복습 결과를 기록한다.
7. 당일 미처리 항목은 carryover/backlog 정책에 따라 다음 날 계획에 반영한다.

## 제외할 것

v0.1에서는 제외한다.

- 정교한 SRS 알고리즘
- AI 기반 문제 생성
- 고급 통계
- 친구/랭킹/소셜 기능
- 결제
- 웹 대시보드

## 미결정 사항

- N/day 상한
  - 하드캡을 둘 것인가?
  - 소프트캡과 경고만 둘 것인가?
- Exposure 랜덤 발송 기본값
  - 하루 1회
  - 하루 2회
  - 하루 3회
- Review 세션 기본값
  - 기본 ON
  - 기본 OFF
  - 알림에서 선택적으로 제안
- 연기 UX
  - 30분 뒤
  - 1시간 뒤
  - 오늘 패스
- Carryover backlog 상한
  - 오늘 목표의 2배
  - 주간 목표 기준
  - 감쇠 정책 적용

## 현재 추천 결정

- N/day는 소프트캡으로 시작
- 30개 초과 시 경고
- 50개 초과 시 강한 경고
- Max pings/day 기본값은 3
- Batch size는 최대 8개
- Review는 기본 강제하지 않음
- Carryover는 오늘 목표의 2배까지만 적극 반영
- AI는 v0.1 이후 재검토

## 다음 액션

- [[MVP Spec]]
- [[Decision Log]]
- [[Bot Commands]]
- [[Database Schema]]
- [[Exposure Scheduling Policy]]
- [[Review Session Logic]]
- [[AI Usage]]
- [[Implementation Plan]]
- [[Planning Control]]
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
- [[Technical Architecture]]
- [[UX Message Guide]]
- [[Risk Register]]
- [[Event Tracking Spec]]
- [[Verification Gates]]
