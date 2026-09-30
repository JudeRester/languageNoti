# Multilingual Learning and Corpus Multi-Agent Meeting

Status: active — D-01 through D-08 accepted; D-09 through D-15 pending

Date: 2026-07-20 UTC

## Purpose

지금까지 논의한 사용자 언어 선택, 뜻 표시 언어, sense 기반 학습, 다국어 코퍼스, CEFR, 라이선스, 저장소 분리, 기존 파일럿 데이터 마이그레이션을 하나의 제품·데이터 정책으로 정리한다.

2026-07-20에 제품 책임자가 D-01부터 D-08까지 권고안대로 승인했다. 확정 내용은 `Decision Log.md`에 기록한다.

## Owner Approval

- D-01: 여러 학습 프로필 저장, 한 번에 하나만 active
- D-02: corpus sense와 수동 custom sense를 학습 단위로 사용
- D-03: 영어 뜻 fallback은 사용자 opt-in일 때만 사용
- D-04: 기존 학습 테스트 데이터는 언어 추정 없이 migration 전에 초기화 가능
- D-05: 언어 전환은 다음 사용자 로컬 학습일부터 적용
- D-06: 독일어 canary는 수동 추가와 검수된 독일어-한국어 seed로 시작
- D-07: MERLIN text CEFR을 독일어 단어/sense CEFR로 표시하지 않음
- D-08: 뜻을 보기 전 회상 응답을 수집하고 기존 `known`을 숙달 근거로 사용하지 않음

D-04 실행은 2026-07-20에 완료했다. 사용자 계정 1건과 알림 설정 1건을 유지하고 학습 항목 및 종속 학습 기록을 초기화했다. 실행 직전 PostgreSQL custom-format backup을 생성하고 `pg_restore --list`와 SHA-256으로 검증했다. backup은 Git 외부의 `backups/languageNoti/language_noti_pre_multilingual_20260720T090210Z.dump`에 보관한다.

## Participants

Main Integrator가 현재 코드·문서와 다음 다섯 역할의 독립 검토를 통합했다.

| 역할 | 주요 검토 범위 |
|---|---|
| Product/UX reviewer | 온보딩, 언어 선택, 언어 전환, 수동 추가와 추천 UX |
| Data architect | Prisma 경계, LearningProfile, sense, release, snapshot, migration |
| Corpus/license governor | 출처 승인, 파생물, attribution, 재배포와 라이선스 격리 |
| Learning-science reviewer | 노출·회상·Review 신호, 예문, CEFR 오용, carryover |
| Operations/red-team reviewer | 실DB, 예약 batch, idempotency, rollout, rollback, 성능 |

모든 역할은 읽기 전용으로 검토했다. 문서 작성은 Main Integrator 한 명이 담당한다.

## Evidence Reviewed

- 현재 사용자는 `uiLanguage`, 학습 언어, 뜻 언어를 저장하지 않는다.
- `VocabularyItem`은 `term + meaning` 중심이며 언어·품사·sense·corpus release가 없다.
- 중복 기준은 `userId + normalizedTerm`이고 정규화 locale은 `en-US`로 고정돼 있다.
- planner는 사용자의 활성 단어를 하나의 풀로 읽고, batch/review는 `term`과 `meaning`만 snapshot한다.
- 제품 명세의 기본 단어장 선택은 아직 구현되지 않았다.
- 코퍼스 파일럿은 앱 런타임과 분리된 연구 경로다.
- 독일어는 45 lexeme·184 sense와 CEFR 학습자 텍스트가 있으나 단어/sense CEFR은 없다.
- 영어 CEFR은 C1/C2 lexeme 범위이고, 스웨덴어는 sense와 gloss가 없다.
- 한국어 gloss 공급 경로는 아직 없다.
- 2026-07-20 읽기 전용 DB 점검 기준 사용자는 paused이고, 2026-07-18의 과거 scheduled batch 1개가 남아 있다.
- 기존 M42/M20 no-go 사유는 다국어 설계와 별도로 계속 해소해야 한다.

근거 문서는 [Multilingual Corpus Pilot](./corpus-pilot.md), [MVP Readiness Snapshot](./mvp-readiness-snapshot.md), [Prisma schema](../prisma/schema.prisma), [Decision Log](../Projects/Telegram%20SRS%20Bot/Decision%20Log.md)다.

## Executive Conclusion

코퍼스를 현재 `term + meaning` 모델에 바로 연결하지 않는다. 먼저 언어와 학습 단위를 안전하게 분리하고, 표시한 콘텐츠와 출처를 불변 snapshot으로 남겨야 한다.

권장 진행 순서는 다음과 같다.

```text
언어·학습 프로필 정책 승인
→ additive schema와 기존 데이터 격리
→ sense 단위 수동 학습
→ Review 신호 수정
→ immutable corpus shadow import
→ 독일어 1-user canary
→ 검수된 추천
→ 다중 프로필 전환
→ 동시 다중언어 실험
```

현재 다국어 코퍼스의 판정은 다음과 같다.

| 사용 범위 | 판정 |
|---|---|
| 로컬 수집·공통 schema 연구 | 가능 |
| 내부 검색·shadow 추천 평가 | 조건부 가능 |
| 봇의 자동 corpus 추천 | no-go |
| 독일어 CEFR 단어 추천 | no-go |
| 공개 bulk artifact 재배포 | no-go |

## Consensus Baseline

다섯 역할이 공통으로 지지한 안전 기준이다.

1. `uiLanguage`, `targetLanguage`, `explanationLanguage`를 서로 다른 값으로 저장한다.
2. 사용자는 여러 `LearningProfile`을 보유할 수 있지만 첫 버전에서는 하나만 active로 둔다.
3. 코퍼스 학습 단위는 lemma가 아니라 sense다. 수동 입력은 `custom sense`로 취급한다.
4. 현재 수동 추가 단어와 종속 학습 기록은 폐기 가능한 개발 테스트 데이터로 취급하며 migration 전에 초기화한다. 초기화 전까지 언어를 자동 추정하지 않는다.
5. 알림 시간대와 max pings는 사용자 전역, daily target과 carryover는 학습 프로필 소속으로 둔다.
6. 노출·Review에는 실제 표시한 언어, sense, gloss, 예문, CEFR 근거, corpus release를 snapshot한다.
7. 코퍼스 release는 불변 버전과 SHA-256으로 고정하고 기존 학습 항목을 자동 교체하지 않는다.
8. CEFR에는 적용 범위와 생성 방법을 저장한다.

   - 범위: `lexeme | sense | example | text`
   - 방법: `source | mapped | derived | human`

9. MERLIN text CEFR을 독일어 단어나 sense CEFR로 복사하지 않는다.
10. source gloss, 번역 gloss, 사용자 override를 별도 레코드로 유지한다.
11. 직접 추가와 corpus 추천은 같은 학습 흐름을 쓰되 출처와 품질 상태를 보존한다.
12. schema migration은 expand/contract 방식으로 하고 이미 발송한 snapshot과 학습 이력은 변경하지 않는다.
13. corpus 사용자 노출 승인은 intake 승인, 내부 사용 승인, 공개 재배포 승인과 분리한다.
14. 앱 코드, 언어별 pipeline, 라이선스별 release artifact의 경계를 분명히 한다.

## Proposed Product and Data Model

```text
User
├── uiLanguage
├── timezone
├── notificationSettings
└── LearningProfile[]
    ├── targetLanguage
    ├── explanationLanguage
    ├── currentCefr?
    ├── targetCefr?
    ├── fallbackPolicy
    ├── dailyTargetCount
    ├── status
    └── LearningItem[]
        ├── identityKey
        ├── sourceType: manual | corpus
        ├── corpusReleaseId?
        ├── corpusLexemeId?
        ├── corpusSenseId?
        ├── selectedGlossId?
        ├── term
        ├── customMeaning?
        └── learningState
```

중복 기준은 `learningProfileId + identityKey`로 전환한다.

```text
corpus:<stable-sense-key>
manual:<language>:<normalization-version>:<content-hash>
```

검색과 통계에 필요한 값은 컬럼으로, 실제 표시 콘텐츠 전체는 `displaySnapshot` JSON으로 저장하는 혼합형을 권장한다.

## Learning Flow

### Onboarding

필수 질문은 세 개로 제한한다.

1. 봇 표시 언어
2. 학습 언어
3. 뜻 언어

CEFR은 `잘 모르겠음`과 건너뛰기를 허용한다. Telegram `language_code`는 UI 언어의 제안값일 뿐 자동 확정값이 아니다.

### Add

- `/add Bank - 은행`: active profile의 언어를 사용한 빠른 `custom sense`
- `/add Bank`: corpus sense 검색 후 사용자가 의미를 선택
- corpus 검색 결과가 없거나 선택한 뜻 언어가 없으면 직접 뜻 입력
- 같은 lemma의 다른 품사·sense는 별도 항목으로 허용

### Exposure

- target language, 품사, 하나의 sense, explanation language의 gloss를 표시
- 예문은 해당 sense와 연결된 target-language 문장만 사용
- “읽기만”은 열람 신호이며 숙달 신호가 아니다

### Review

현재 Review는 뜻을 본 뒤 `known`을 누르게 하므로 회상 성공을 측정하지 못한다. corpus canary 전에 뜻을 보기 전 다음 응답을 허용하는 방안을 권장한다.

```text
뜻이 떠오름 | 애매함 | 모름 | 힌트
```

힌트 없는 회상과 힌트 후 친숙도를 다른 신호로 저장한다.

### Recommendation

- 자동 대량 등록은 하지 않는다.
- 3~5개 후보를 미리 보여주고 사용자가 선택한다.
- 선택한 뜻 언어의 gloss와 해당 sense 예문이 없는 항목은 자동 추천에서 제외하고 검색·수동 선택만 허용한다.
- CEFR이 없거나 범위가 다른 경우 특정 레벨로 표시하지 않는다.

## Corpus and License Policy

출처 상태는 Boolean `approved` 하나로 관리하지 않는다.

```text
quarantined
→ approved-for-intake
→ approved-for-internal-use
→ approved-for-user-display
→ approved-for-public-redistribution
→ retired
```

상위 단계는 자동 승계하지 않는다. gloss, example, CEFR 각각에 source record와 라이선스 provenance가 필요하다.

권장 저장소·artifact 경계는 다음과 같다.

```text
langti-corpus-core
├── schema
├── validators
└── release tooling

langti-corpus-{language}
├── source manifests
└── language pipeline

release artifacts
├── language
├── upstream source
└── license family
```

앱은 branch나 `latest`가 아니라 immutable release ID, schema version, artifact checksum, source/license manifest checksum을 참조한다. 대용량 raw/derived 데이터는 앱 Git 저장소에 넣지 않는다.

BY-SA 원문을 번역·수정·결합한 artifact는 보수적으로 BY-SA 파생 계층으로 분리한다. 이 문서는 법률 자문이 아니라 엔지니어링 위험 통제 정책이다.

## Disagreements and Trade-offs

### Current-day language switch

Product 관점은 다음 로컬 날짜부터 전환하면서 이미 계획한 오늘 batch를 유지하는 방안을 선호했다. Operations 관점은 즉시 전환을 허용할 경우 이전 프로필의 scheduled batch를 `skipped(profile_changed)`로 보존해야 한다고 지적했다.

통합 권고:

- 기본 전환은 다음 로컬 날짜
- 기본 경로에서는 오늘의 기존 batch 유지
- 명시적 즉시 전환은 별도 고급 동작
- 즉시 전환 시 scheduled batch는 수정·삭제하지 않고 skipped
- sending 또는 sent-unrecorded는 자동 처리하지 않음

### Machine-translated gloss

Product와 learning 관점은 명확한 표시와 사용자 동의가 있으면 제한적으로 허용할 수 있다고 봤다. License 관점은 번역 lineage, 파생 라이선스, 모델 버전, 검수 상태가 없으면 사용자 표시를 보류해야 한다고 봤다.

통합 권고:

- 첫 독일어 canary에서는 기계 번역 자동 노출 금지
- 별도 translation gate를 만든 뒤 opt-in 실험

### Example requirement

Learning 관점은 sense와 맞는 예문을 자동 추천의 필수 조건으로 제안했다. Product 관점은 수동 추가의 마찰을 줄이기 위해 예문 없는 항목도 허용할 필요가 있다고 봤다.

통합 권고:

- 자동 추천: 검증된 sense 예문 필수
- 검색·수동 선택: 예문 없어도 허용

### Corpus storage

Data 관점은 초기에는 artifact와 release metadata만으로 시작할 수 있다고 봤고, Operations 관점은 raw JSONL의 runtime 직접 검색을 금지하고 검색용 DB/index를 요구했다.

통합 권고:

- raw/derived artifact는 외부 불변 artifact
- PostgreSQL 또는 별도 index에는 승인된 검색 subset만 import
- 전체 관계형 catalog 정규화는 검색 요구가 확인된 뒤 진행

## Owner Decision Register

아래 항목은 구현 전에 제품 책임자가 승인하거나 수정해야 한다.

| ID | 결정 | 권장안 | 차단 범위 |
|---|---|---|---|
| D-01 | active 학습 프로필 수 | 여러 개 저장, 한 번에 1개 active | schema·planner |
| D-02 | 학습 항목의 기본 단위 | corpus sense, 수동 custom sense | schema·Add·Review |
| D-03 | 뜻 언어 fallback | 사용자 opt-in 때만 영어 fallback, 실제 언어 표시 | onboarding·추천 |
| D-04 | 기존 학습 테스트 데이터 | 사용자·알림 설정을 유지하고 migration 전에 학습 데이터 초기화 | migration |
| D-05 | 언어 전환과 예약 batch | 다음 로컬 날짜 적용; 즉시 전환은 scheduled를 skipped | planner·sender |
| D-06 | 독일어 canary 콘텐츠 | 수동 추가 우선, 검수된 한국어 gloss만 추천 | 독일어 파일럿 |
| D-07 | 독일어 CEFR 표시 | word/sense에는 미확정, MERLIN은 text 연구값만 유지 | 추천·UI |
| D-08 | Review 신호 | 뜻 보기 전 회상 응답 추가; 기존 known을 숙달로 사용하지 않음 | 학습 지표 |
| D-09 | 자동 추천 품질 gate | sense·뜻 언어 gloss·검증 예문·provenance 필수 | 추천 |
| D-10 | 기계 번역 gloss | 첫 canary 제외, lineage/license/review gate 후 opt-in | 번역 pipeline |
| D-11 | 사용자 수정 의미 재사용 | 개인 override가 기본, 별도 동의 없이 corpus 환류 금지 | 개인정보·라이선스 |
| D-12 | corpus repo/release 구조 | schema v2 후 core+언어별 pipeline, 라이선스별 artifact | 데이터 운영 |
| D-13 | carryover 상한 | 초기 실험값으로 daily target의 50% 제안 | planner |
| D-14 | 숙달 기준 | 서로 다른 날짜의 힌트 없는 성공 2회 이상 제안 | Review·통계 |
| D-15 | public artifact 시점 | 현재 no-go, record-level provenance와 release gate 후 재검토 | 외부 배포 |

D-01~D-08은 승인됐다. D-09~D-15는 구현 단계별 실험값과 외부 배포 정책으로 계속 보류한다.

## Multi-Agent Operating Policy

다국어·코퍼스처럼 여러 정책이 결합된 작업에는 다음 방식을 사용한다.

### Decision phase

1. Main Integrator가 하나의 decision brief와 확인할 코드·문서·DB 범위를 고정한다.
2. Product/UX, Data, Corpus/license, Learning, Operations 역할이 같은 brief를 읽고 병렬로 독립 검토한다.
3. 검토 역할은 원칙적으로 읽기 전용이며 서로의 결론을 먼저 보지 않는다.
4. Main Integrator가 합의, 충돌, 증거 부족을 표로 통합한다.
5. 되돌리기 어렵거나 제품 의미를 바꾸는 항목은 Owner Decision Register로 올린다.
6. 승인된 결정만 `Decision Log.md`와 구현 backlog에 반영한다.

### Implementation phase

1. schema·migration 작업을 먼저 한 명이 소유한다.
2. UX, corpus importer, planner/Review, verification은 파일 소유권이 겹치지 않을 때 병렬 실행한다.
3. DB migration과 같은 기반 contract가 확정되기 전에는 의존 구현을 시작하지 않는다.
4. corpus/license reviewer는 artifact manifest와 provenance gate를 독립 검증한다.
5. verification agent는 언어 충돌, 다의어, stale batch, rollback을 적대적으로 점검한다.
6. Main Integrator만 공통 문서, 최종 통합, commit을 담당한다.

### Required Agent Output

각 역할은 다음 형식으로 보고한다.

- 확인한 evidence
- 결론
- 반대 의견과 실패 시나리오
- 추천 기본값
- owner decision이 필요한 항목
- 변경 파일 또는 `none`
- 검증 결과와 남은 위험

### Parallelization Rule

- 병렬화: 독립 검토, 서로 다른 모듈 구현, 테스트 설계, 라이선스 audit
- 순차화: policy 승인 → schema → migration/backfill → planner/sender → canary
- 같은 schema, migration, decision log, 문서 인덱스는 동시에 여러 agent가 수정하지 않는다.

항상 다섯 역할을 모두 호출할 필요는 없다. routine 코드 변경은 구현 worker와 verification agent로 충분하며, 제품 의미·DB·라이선스·운영이 동시에 바뀔 때만 전체 decision cell을 사용한다.

## Safe Rollout Gate

다국어 corpus canary는 다음을 모두 만족하기 전까지 no-go다.

1. 기존 M42/M20 no-go 사유 해소
2. DB backup 복구 리허설
3. 과거 scheduled/sending 위험 row 0건
4. 승인된 범위의 기존 학습 테스트 데이터 reset 완료
5. profile revision을 포함한 idempotency
6. batch/review의 언어·sense·release snapshot
7. 영어/독일어 동형어와 다의어 테스트
8. immutable corpus release와 license manifest
9. 언어 전환 시 stale batch 미발송 테스트
10. feature flag와 구버전 rollback 리허설
11. 독일어 1-user 수동 `plan:once`/`send:once` canary
12. 언어 불일치, 중복 발송, 허용시간 위반 0건

## Implementation Status

2026-07-20에 D-01~D-08 구현, 학습 테스트 데이터 reset, additive migration, shadow import, rollback rehearsal, synthetic de-ko canary를 완료했다. 실제 사용자는 `paused` 상태를 유지하며 `de -> ko` 전환만 다음 로컬 날짜로 예약했다. 외부 Telegram 발송은 수행하지 않았다.

세부 실행 증거와 남은 gate는 [Multilingual Learning Rollout Record](./multilingual-rollout-2026-07-20.md)를 따른다. D-09~D-15, 외부 인간 검수, 실제 Telegram same-commit evidence, M20 go는 계속 보류한다.
