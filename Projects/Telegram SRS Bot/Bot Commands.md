# Bot Commands

Status: draft

## 기본 명령어

- /start: 봇 시작 및 온보딩
- /settings: 학습 설정 변경
- /add: 단어 추가
- /list: 단어 목록 조회
- /today: 오늘 학습 상태 조회
- /review: Review 세션 시작
- /pause: 알림 일시정지
- /resume: 알림 재개

## 온보딩 흐름

### /start

처음 사용자:

1. 사용자 레코드를 만든다.
2. 기본 설정을 만든다.
3. 단어 추가 방법을 안내한다.
4. /settings와 /add를 제안한다.

기존 사용자:

1. 오늘 상태를 요약한다.
2. 다음 가능한 행동을 보여준다.

## 단어 추가

### /add

입력 형식:

```text
/add word - meaning
```

예시:

```text
/add inevitable - 피할 수 없는
```

처리 규칙:

- 동일 사용자의 동일 term은 중복 등록하지 않는다.
- 중복이면 기존 항목을 보여주고 수정 기능은 후순위로 둔다.
- meaning이 없으면 입력 예시를 다시 보여준다.

## 설정

### /settings

표시 항목:

- N/day
- 허용 시간대
- Max pings/day
- Batch size
- 알림 상태

설정 버튼:

- 목표량 변경
- 시간대 변경
- 알림 횟수 변경
- 일시정지
- 재개

## Exposure 메시지 버튼

- 복습 시작
- 30분 뒤
- 1시간 뒤
- 오늘 패스

## Review 버튼 후보

- 알고 있음
- 헷갈림
- 모름
- 힌트

## 설정 항목

- N/day
- 허용 시간대
- Max pings/day
- Batch size
- 최소 알림 간격
- Carryover 사용 여부

## /today 표시 항목

- 오늘 목표
- 오늘 노출
- 오늘 Review
- 남은 단어
- carryover
- backlog
- 다음 알림 예상 시간

## /review 흐름

1. 오늘 노출된 단어 중 Review 후보를 고른다.
2. 후보가 없으면 오래 노출되지 않은 단어에서 고른다.
3. 한 세션은 최대 10개로 제한한다.
4. 사용자가 중간에 멈출 수 있다.
