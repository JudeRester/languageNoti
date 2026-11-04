# 아키텍처 및 학습 스택 재평가 담론 — 2026-10-01

Status: discussion record — 장기 스택, Mk.2, ORM 교체, DB 이관 미승인

## 목적과 경계

현재 라이브 서비스를 어떤 형태로 유지할지, PoC 기반 Mk.2를 만들지, Prisma 또는 전체 애플리케이션 스택을 바꿀지에 관한 논의를 기록한다. 후속 논의에서 제기된 망각곡선 기반 단어 플래닝 요구도 함께 반영한다.

이 문서는 구현 승인이 아니다. 현재 운영 명령은 [Architecture Review - 2026-10-01](./architecture-review-2026-10-01.md)과 각 운영 런북을 따른다.

문서의 서술은 다음처럼 해석한다.

- 제품 책임자가 직접 밝힌 범위는 **승인 경계**다.
- Git과 코드에서 확인한 내용은 **관찰 사실**이다.
- 세 에이전트의 수렴점과 검증 순서는 **권고안**이며 승인된 작업 계획이 아니다.
- 잠정 판정과 미결정 사항은 후속 의사결정의 입력이다.

명시적으로 확인된 경계:

- 제품 책임자는 DB 이관 또는 DB 교체에 동의하지 않았다.
- 현재 PostgreSQL, 스키마, 데이터는 이번 담론의 교체 대상이 아니다.
- 별도 Mk.2 코드베이스 구현은 승인되지 않았다.
- Prisma 제거, Python 전환, Node.js 교체도 승인되지 않았다.
- 향후 기능 때문에 스키마 변경이 필요할 수 있으나, 구체적인 변경안과 데이터 처리 방식을 검토하기 전에는 승인된 것으로 보지 않는다.
- 여기서 `DB 이관`은 운영 데이터를 다른 DB 또는 새 저장소로 옮기는 작업을 뜻한다. 기존 Prisma migration 이력과 향후 additive schema migration은 별도 의사결정이다.

## 논의가 시작된 이유

라이브 서비스는 bot, admin, scheduler라는 세 실행 단위로 나뉘어 있고 systemd user service와 linger를 사용한다. 이 운영 방식 검토 중 전용 Linux 서비스 계정, Prisma 제거, Node.js 외 런타임, 별도 Mk.2 가능성이 함께 언급됐다.

제품 책임자는 다음 문제를 제기했다.

1. DB 이관을 승인한 적이 없다.
2. 현재 스택이 어떤 과정을 거쳐 선택됐는지 명확하지 않다.
3. 기존 구현이 있다는 이유만으로 스택을 유지하는 것은 충분한 근거가 아니다.
4. 향후 망각곡선 기반 단어 플래닝과 여러 기능 개선이 필요하므로, 현재 기능 보존 비용만이 아니라 미래 기능의 개발 효율도 평가해야 한다.

## 확인된 스택 선택 이력

Git 이력에는 다음 기록이 존재한다.

| 순서 | commit | 기록 |
| --- | --- | --- |
| 1 | `68a6d98` | 구현 전 `Technical Architecture.md` 추가 |
| 2 | `568dfd6` | Node.js·TypeScript 기반 scaffold |
| 3 | `dd80bd6` | Prisma persistence slice |
| 4 | `8d16bb8` | 상세 stack rationale와 대안 비교 보강 |

따라서 “선택 이력이 전혀 없다”고 단정하는 것은 정확하지 않다. 하지만 제품 책임자의 명시적인 승인, 후보별 benchmark, 최소 구현 비교, 운영·복구·장기 유지비용 분석은 확인되지 않았다. 상세 대안 비교도 구현이 진행된 뒤 보강됐다.

결론적으로 **기술 추천 기록은 있지만, 장기 스택을 확정하는 승인된 ADR로 보기에는 증거가 약하다.** 기록의 존재와 제품 책임자의 승인은 구분한다.

## 세 입장의 토론

### 현재 스택 유지 측

유지 측은 과거 결정 기록이 약하다는 점을 인정했다. 다만 약한 기록은 교체 필요성을 자동으로 증명하지 않는다고 주장했다.

- PostgreSQL constraint, transaction, idempotency key와 `FOR UPDATE SKIP LOCKED`가 실제 발송 안전성을 담당한다.
- timezone, planner, Review 상태 전이와 Telegram callback에 이미 검증된 코드와 테스트가 있다.
- 같은 DB를 사용하는 별도 저장소는 schema와 migration의 canonical owner를 불명확하게 만들 수 있다.
- 운영 격리는 별도 Git 저장소보다 worktree, test DB, 환경 변수, token, 실행 경로와 프로세스 경계로 결정된다.
- 같은 저장소의 spike라면 기존 계약과 테스트를 사용하고 유효한 변경만 선택적으로 반영할 수 있다.

유지 측도 Prisma를 반드시 유지해야 한다고 주장하지 않았다. PostgreSQL 유지 근거는 강하지만 Prisma의 가치는 별도로 검증해야 한다고 봤다.

### 현재 입장 반대 측

반대 측은 현재 구현이 있다는 사실을 장기 유지 결정으로 사용해서는 안 된다고 주장했다.

- 상세한 스택 유지 논리는 상당한 구현 뒤에 작성됐다.
- `createApp()`이 bot, planner, sender, admin과 모든 repository를 함께 조립해 프로세스별 경계와 맞지 않는다.
- 공용 `.env`, mutable working tree, NVM, 제품·pilot·evidence 도구의 단일 package 누적은 초기 PoC 구조가 운영 구조에 남은 증거다.
- 핵심 sender claim은 Prisma CRUD가 아니라 raw SQL과 PostgreSQL lock을 사용한다.
- fake 기반 테스트 수만으로 실제 PostgreSQL 동시성 동등성을 증명할 수 없다.

반박을 거친 뒤 반대 측도 별도 Mk.2 전체 구현을 즉시 시작할 근거는 부족하다고 수정했다. 먼저 Mk.1 내부 composition 분리와 database adapter spike를 수행하고, 변경 확산과 정량 우위가 확인될 때만 별도 Mk.2를 다시 심사하는 데 동의했다.

### 중도 판정과 수렴점

중도 측은 전체 Mk.2 병행 개발보다 제한된 추출과 shadow 검증을 권고했다. 어느 시점에도 동일 기능의 production write 또는 Telegram side effect를 두 구현이 함께 소유해서는 안 된다는 조건을 붙였다.

최종 반박 후 세 입장은 다음으로 수렴했다.

1. 별도 Mk.2 저장소를 지금 만들 근거는 부족하다.
2. 현재 저장소의 별도 worktree와 spike branch가 첫 검증 단위로 적합하다.
3. 운영 DB를 실험에 사용하지 않고 동일 migration을 적용한 test PostgreSQL을 사용한다.
4. 먼저 bot, planner, sender, admin의 composition과 환경 계약을 분리한다.
5. Prisma는 기준 구현으로 남기고 thin SQL adapter와 비교한다.
6. 대체 구현이 안전성과 유지보수성을 보존하면서 명확히 우수할 때만 기능 단위로 채택한다.
7. 동점이면 기존 구현을 유지한다.

이 수렴은 구현 승인이 아니라 현재까지의 권고안이다.

## 미래 기능을 반영한 논점 수정

앞선 토론은 현재 동작 보존과 전환 위험에 비중이 컸다. 제품 책임자는 망각곡선 기반 단어 플래닝을 포함해 개선할 기능이 많으며, 관련 라이브러리가 현재 스택에 존재하는지와 실제 적용 효율이 나는지는 다른 문제라고 지적했다.

> 현재 기능을 안정적으로 유지할 수 있다는 사실만으로 미래 기능 개발에 적합한 스택이라고 결론 내리지 않는다.

현재 [planner](../src/scheduler/planner.ts)는 후보 단어를 일일 목표만큼 선택하고 사용자 시간창의 발송 slot에 배분한다. 단어별 기억 가능성이나 다음 복습 시각을 계산하지 않는다.

현재 `VocabularyItem`은 마지막 노출·복습 시각과 노출·복습·실수 누계를 저장하고, Review는 `known | unsure | unknown` 결과를 기록한다. 망각곡선 또는 FSRS 기반 계획에는 다음 상태가 추가로 필요할 수 있다.

- 다음 복습 예정 시각
- 단어별 difficulty와 stability
- 계산 시점의 retrievability
- learning, review, relearning 상태
- 마지막 rating과 경과 시간
- scheduler 버전과 parameter set
- 재계산 가능한 review event history

정확한 필드는 학습 정책과 알고리즘을 먼저 선택한 뒤 정한다. 이 문서는 schema 변경을 승인하지 않는다.

## 라이브러리 존재와 실제 적용 효율

Node.js·TypeScript에는 [`ts-fsrs`](https://github.com/open-spaced-repetition/ts-fsrs)가 있고, Python에는 [`py-fsrs`](https://github.com/open-spaced-repetition/py-fsrs)가 있다. 두 생태계 모두 FSRS scheduler 구현을 제공하므로 라이브러리의 단순 존재 여부만으로 런타임을 선택할 수 없다.

실제 적용 비용은 다음 통합 정책에서 발생한다.

- 노출과 능동 회상을 서로 다른 학습 신호로 취급할지
- 현재 rating을 scheduler rating에 어떻게 대응할지
- hint 사용과 response time을 기억 상태 계산에 사용할지
- due, overdue, carryover, 신규 단어를 일일 목표 안에서 어떻게 섞을지
- Telegram 알림을 놓친 경우 due 상태를 어떻게 처리할지
- 기존 데이터에서 초기 card state를 어떻게 만들지
- 알고리즘이나 parameter version 변경 시 기존 card를 어떻게 재계산할지
- 사용자별 목표 기억률과 개인화 optimizer를 언제 도입할지

현재 TypeScript 도메인과 Review 흐름을 재사용할 수 있다는 점은 `ts-fsrs`의 이점이다. Python은 향후 NLP, embedding, 통계 모델링, 대규모 offline optimization이 제품의 중심이 될 경우 비교 가치가 커질 수 있다. 어느 쪽도 아직 우위가 입증되지 않았다.

## 수정된 평가 범위

Prisma와 thin SQL만 비교해서 장기 아키텍처 결정을 끝내지 않는다. 미래 학습 기능을 대표하는 vertical slice도 포함해야 한다.

제안된 검증 흐름:

1. 기존 Review 응답을 명시적인 학습 event로 변환한다.
2. 단어별 기억 상태를 갱신한다.
3. 특정 시점의 retrievability와 due 시각을 계산한다.
4. due, overdue, carryover, 신규 단어를 일일 목표에 맞게 선별한다.
5. 결과를 현재 timezone·발송 slot planner에 전달한다.
6. 동일 fixture와 test PostgreSQL로 구현 결과를 비교한다.

평가 순서는 학습 정책과 계산 결과의 정확성, transaction·동시성·idempotency, 기존 자산 재사용률, schema evolution, 테스트·배포·관측 비용, 대표 기능의 수정 범위, 마지막으로 성능이다. 현재 사용자 규모에서는 처리 성능만으로 런타임이나 ORM을 바꿀 근거가 약하다.

## 잠정 판정

| 대상 | 현재 판정 | 근거 또는 조건 |
| --- | --- | --- |
| PostgreSQL | 유지 근거 강함 | 무결성, transaction, claim, 운영 데이터 |
| 운영 DB·데이터 | 이관·교체 미승인 | 제품 책임자의 명시적 경계 |
| Node.js·TypeScript | 유력한 기준선 | 기존 도메인과 테스트, FSRS 후보 존재 |
| grammY | 당분간 유지 | 현재 문제의 원인이라는 증거 없음 |
| Prisma | 열린 결정 | schema/migration/CRUD 가치와 결합 비용 비교 필요 |
| thin SQL | 검증 후보 | 실제 PostgreSQL contract test 필요 |
| Python | 조건부 후보 | NLP·모델링 로드맵과 전체 운영비용으로 판단 |
| 별도 Mk.2 저장소 | 보류 | 독립 배포 필요와 정량 우위가 입증돼야 함 |
| 망각곡선 알고리즘 | 미결정 | 단순 곡선, FSRS, rating 정책 비교 필요 |

## 아직 결정되지 않은 사항

- FSRS를 채택할지, 더 단순한 규칙 기반 scheduler로 시작할지
- Review rating과 hint를 어떤 학습 신호로 사용할지
- 개인별 optimizer를 도입할 데이터량과 시점
- 기억 상태를 기존 table에 둘지 별도 card/state table로 둘지
- schema 변경과 기존 데이터 초기화·backfill 정책
- composition 분리와 학습 vertical slice의 실제 작업 범위
- Prisma와 thin SQL 비교 기준 및 임계값
- Python 비교를 시작할 제품 로드맵 조건
- 별도 Mk.2로 승격할 정량적 조건

## 현재 결론

현재 스택은 과거 선택 기록만으로 영구 유지가 확정되지 않는다. 반대로 현재 구조에 기술 부채가 있고 미래 기능이 많다는 사실만으로 전체 재작성도 정당화되지 않는다.

현재 가장 근거가 강한 방향은 운영 시스템과 DB를 그대로 유지하면서 격리된 환경에서 다음 두 가설을 검증하는 것이다.

1. 현재 코드를 역할별 composition으로 분리하면 운영·변경 경계가 충분히 개선되는가?
2. 미래 학습 플래닝 vertical slice를 현재 TypeScript 기준선에서 구현할 때 대체 adapter 또는 런타임보다 실제 비용이 낮은가?

검증 결과가 나오기 전에는 현 스택 유지, Prisma 제거, Python 전환, 별도 Mk.2 중 어느 것도 장기 결정으로 확정하지 않는다.

