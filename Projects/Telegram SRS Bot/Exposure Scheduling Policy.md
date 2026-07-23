# Exposure Scheduling Policy

Status: active

## 원칙

- 알림은 사용자의 허용 시간대 안에서만 보낸다.
- 하루 발송 횟수는 max pings/day를 넘지 않는다.
- 메시지 1회당 단어는 최대 8개로 제한한다.
- Exposure에서는 반응시간을 측정하지 않는다.

## 기본값

- Max pings/day: 2
- Batch size: 자동 계산
- Batch size 최소: 3개
- Batch size 최대: 8개
- 최소 알림 간격: 90분
- 계획 슬롯 수: Max pings/day와 최소 알림 간격 안에서 자동
- 기본 허용 시간대: 09:00~21:00

## Batch 계산

기본 계산:

```text
batch_size = ceil(today_target_count / max_pings_per_day)
```

제한:

- batch_size가 3보다 작으면 3으로 올린다.
- batch_size가 8보다 크면 8로 제한한다.
- 제한 때문에 처리하지 못한 단어는 carryover 후보가 된다.

예시:

- N/day 10, max pings/day 3 -> batch size 4, 총 3회 이내 발송
- N/day 10, max pings/day 2 -> batch size 5, 총 2회 발송
- N/day 24, max pings/day 3 -> batch size 8, 총 3회 발송
- N/day 30, max pings/day 3 -> 24개까지 발송 가능, 6개 carryover 후보

## 대량 목표 처리

하루 목표량이 큰 경우 다음 순서로 처리한다.

1. 허용된 ping 수 안에서 batch를 분산한다.
2. 처리하지 못한 단어는 carryover로 넘긴다.
3. carryover가 누적되면 batch size 상향을 제안한다.
4. 그래도 부족하면 사용자에게 목표 조정을 권고한다.

## 발송 시간 계산

1. 사용자의 허용 시간대를 분 단위 구간으로 변환한다.
2. max pings/day와 최소 알림 간격을 적용해 결정적인 정규 슬롯(canonical slots)을 만든다.
3. 실행마다 하나의 planning instant를 캡처하고, 그 시각과 같거나 이전인 슬롯을 제외한다.
4. 남은 미래 슬롯의 원래 시각과 sequence를 유지한다. 슬롯을 앞으로 옮기거나 다시 번호를 매기거나 압축하지 않는다.
5. 남은 슬롯만으로 당일 용량과 carryover를 다시 계산한다.

예시:

- 허용 시간대: 09:00~21:00
- Max pings/day: 2
- 정규 슬롯: 09:00(sequence 1), 15:00(sequence 2)
- 10:00에 계획하면 09:00 슬롯은 제외하고 15:00(sequence 2)만 유지
- 15:00 또는 그 이후에 계획하면 미래 슬롯이 없으므로 batch를 만들지 않고 time-exhausted로 기록

## Carryover 우선순위

1. 전날 미처리 carryover
2. 약한 단어
3. 신규 단어
4. 장기 미노출 단어

## 폭주 방지

- 적극 이월 상한은 오늘 목표의 2배로 둔다.
- 초과분은 backlog로 분리한다.
- backlog가 일정 수준을 넘으면 목표량 또는 알림 횟수 조정을 제안한다.

## 발송하지 않는 조건

- 사용자가 pause 상태다.
- 현재 시간이 허용 시간대 밖이다.
- 오늘 max pings/day를 이미 채웠다.
- 오늘 보낼 단어가 없다.
- 같은 사용자에게 마지막 알림 후 90분이 지나지 않았다.

## 구현 주의

- node-cron은 due batch를 찾는 트리거로만 사용한다.
- 발송 계획과 발송 결과는 DB에 저장한다.
- 같은 batch가 여러 번 처리되어도 한 번만 sent 상태가 되어야 한다.
- scheduled_for는 UTC timestamp로 저장한다.
- learning_date는 사용자 timezone 기준 local date로 저장한다.
- planning instant와 같은 시각의 슬롯은 이미 경과한 것으로 취급한다.
- 미래 슬롯이 없을 때 elapsed 슬롯을 catch-up 발송으로 바꾸지 않는다.
- v0.1에서는 자정을 넘는 허용 시간대를 지원하지 않는다.
