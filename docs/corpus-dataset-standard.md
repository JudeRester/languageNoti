# Corpus Dataset Standard

Status: active for new collections

Policy version: `corpus-collection-policy-2026-07-20`

## Purpose

앞으로 수집하는 단어 데이터를 언어마다 임의 형식으로 만들지 않고, 공통 레코드 모델과 동일한 승인 조건으로 관리한다.

기존 pilot-v1 artifact를 즉시 변환하거나 덮어쓰지 않는다. 새 수집과 새 release는 v2 계약을 사용하며, v1 데이터는 별도 migration release에서만 변환한다.

## Machine-readable Contracts

| 계약 | 파일 | 역할 |
|---|---|---|
| Corpus record | `data/corpus/schema-v2.json` | lexeme, sense, gloss, example, CEFR, provenance |
| Source manifest | `data/corpus/source-manifest-schema-v2.json` | 출처, snapshot, 권리, PII, 단계별 승인 |
| Release manifest | `data/corpus/release-manifest-schema-v2.json` | 불변 release, artifact checksum, gate 결과 |
| Collection policy | `data/corpus/collection-policy-v1.json` | 수집·사용 조건과 제품 결정 |

새 데이터셋은 네 계약 중 필요한 일부만 선택하는 것이 아니라 모두 따라야 한다.

## Core Data Model

```text
Corpus release
└── Lexeme revision
    ├── lemma
    ├── part of speech
    ├── forms
    ├── Sense[]
    │   ├── Gloss[]
    │   └── Example[]
    ├── CEFR annotation[]
    ├── field-level provenance[]
    └── quality status
```

### Lexeme and lemma

- lemma: 사전에 표시되는 기본형 문자열
- lexeme: 언어, lemma, 품사를 포함한 어휘 단위
- `lexemeId`: release가 바뀌어도 같은 어휘 계보를 연결하는 ID
- `revisionId`: 특정 release에 포함된 불변 레코드 ID

기존 학습 항목은 revision에 고정한다. 새 release가 생겨도 자동으로 내용을 교체하지 않는다.

### Sense

sense는 lexeme의 구분 가능한 의미 하나다. 학습과 Review의 기본 단위다.

예:

```text
Schloss · 독일어 · 명사
├── 성, 궁전
└── 자물쇠
```

각 sense는 stable ID, 순서, gloss 참조, example 참조, provenance를 가진다. gloss나 example이 없는 sense도 연구 데이터로 저장할 수 있지만 자동 추천할 수는 없다.

### Gloss

gloss는 sense를 설명하는 짧은 뜻이다.

필수 정보:

- gloss 언어
- 원문·사람 작성·사람 번역·기계 번역·사용자 입력 중 생성 방식
- 검수 상태
- source와 license provenance
- 번역이면 원본 gloss ID

원본 gloss를 번역문이나 사용자 수정으로 덮어쓰지 않는다.

### Example

예문에는 언어, 연결된 sense, 출처, 콘텐츠 종류, 검수 상태, PII 평가를 저장한다.

- sense에 연결되지 않은 예문은 자동 추천에서 제외
- learner text는 교정된 모범 문장으로 간주하지 않음
- 수동 추가는 예문 없이 허용

### CEFR annotation

CEFR은 다음 두 축을 반드시 저장한다.

- 적용 대상: `lexeme | sense | example | text`와 target ID
- 생성 방법: `source | mapped | derived | human`

금지:

- text CEFR을 lexeme 또는 sense CEFR로 복사
- lexeme CEFR을 모든 sense에 복사
- 번역 대응 단어에 같은 CEFR을 자동 복사
- 근거 없는 CEFR 추정

CEFR이 없다는 이유만으로 학습이나 추천을 차단하지 않는다. 값은 “미확정”으로 처리한다.

### Provenance

lexeme 전체 출처만 저장하지 않고 form, sense, gloss, example, CEFR이 각각 provenance를 참조한다.

최소 정보:

- source ID
- immutable source snapshot ID
- source record key와 가능하면 source field
- license expression
- extract, normalize, map, derive, translate 등의 transformation
- 이전 provenance와의 연결

## Source Conditions

권리는 Boolean 하나가 아니라 다음 상태로 기록한다.

```text
granted | prohibited | conditional | unknown | notApplicable
```

`unknown`은 항상 차단한다. `conditional`은 attribution이나 share-alike 같은 조건을 실제 release에서 이행한 증거가 있을 때만 승인으로 계산한다.

필수 권리 항목:

- commercial use
- copy and storage
- modification
- public display
- redistribution

라이선스와 별도로 PII를 판정한다. 공개 라이선스라고 해서 학습자 텍스트나 개인정보의 사용자 표시·재배포가 자동 승인되는 것은 아니다.

## Approval Stages

| 단계 | 의미 | 주요 차단 조건 |
|---|---|---|
| `collect` | 다운로드와 보관 | 접근조건, 저장 권리, 고정 snapshot, checksum, PII 사전분류 |
| `internalUse` | 내부 변환·분석 | 상업/수정 권리, field provenance, 변환 계보, 접근통제 |
| `userDisplay` | 봇에서 사용자에게 표시 | public display, attribution, 뜻 언어, 품질, CEFR scope, PII |
| `redistribute` | artifact 외부 배포 | 재배포 권리, share-alike, 변경 고지, 완전한 attribution, 불변 release |

`userDisplay`와 `redistribute`는 서로 다른 승인이다. 앱에서 표시할 수 있다는 사실만으로 bulk data 재배포가 허용되는 것은 아니다.

## Content Tiers

| 등급 | 허용 범위 |
|---|---|
| `quarantined` | 감사 보존만 가능 |
| `research-only` | 내부 분석 |
| `searchable` | 운영자 검색 |
| `user-selectable` | 사용자가 확인한 뒤 학습 항목으로 추가 |
| `recommendable` | 자동 추천 후보 |

`recommendable` 최소 조건:

- stable lexeme/sense ID
- 구분 가능한 sense
- 사용자의 explanation language로 검수된 gloss
- 해당 sense와 연결된 target-language 예문
- example PII pass
- field-level provenance
- 사용자 표시가 승인된 license와 attribution

## Translation and Fallback

- 영어 fallback은 사용자 opt-in 때만 사용
- 실제 표시한 언어는 exposure/review snapshot에 저장
- 첫 독일어 canary에는 미검수 기계 번역을 자동 노출하지 않음
- 기계 번역은 provider, model, model version, policy version을 기록
- 사용자 gloss는 기본적으로 개인 데이터이며 별도 동의 없이 공용 corpus에 환류하지 않음

## German Pilot Rules

- 독일어는 필수 파일럿 언어
- 첫 canary는 수동 추가와 검수된 독일어-한국어 seed를 사용
- 자동 추천은 검수된 한국어 gloss와 sense-linked 독일어 예문을 요구
- MERLIN CEFR은 text 범위로만 저장
- MERLIN text CEFR을 독일어 단어/sense CEFR로 표시하지 않음
- 명사의 성·복수형과 동사의 주요 활용형은 독일어 품질 필드로 관리

## Immutable Release

release마다 다음을 고정한다.

- release ID
- record schema와 collection policy version
- builder version과 Git commit
- 모든 input source snapshot
- artifact별 byte size, record count, SHA-256
- license manifest와 attribution bundle checksum
- 단계별 gate 결과
- 이전 release ID

branch나 `latest`를 앱이 직접 참조하지 않는다. 같은 release ID의 파일을 덮어쓰지 않는다.

## New Dataset Workflow

1. source manifest를 candidate 상태로 작성하고 미검토 필드는 null, unknown 또는 빈 evidence로 명시
2. 라이선스 근거와 모든 권리 상태 기록
3. 정확한 version·취득 시각·SHA-256으로 source snapshot 고정
4. collect gate 통과
5. v2 record로 변환하고 field provenance 연결
6. internalUse gate 통과
7. content tier 계산
8. userDisplay 또는 redistribute gate를 목적별로 별도 실행
9. 불변 release manifest 생성
10. 앱은 승인된 release ID와 checksum만 pin

## Legacy v1

`schema-v1.json`과 `sources.json`은 기존 corpus pilot 재현을 위해 유지한다.

- v1의 `approved`는 intake 승인으로만 해석
- v1 ID는 `legacyIds`에 보존하고 stable ID로 자동 승격하지 않음
- v1 artifact를 직접 수정하지 않음
- v2 변환은 새 release ID로 생성

## Audit

Linux/Bash 기준:

```bash
npm run corpus:standards:audit
```

이 감사는 세 schema와 collection policy가 존재하고, 승인 단계·콘텐츠 등급·독일어·CEFR·fallback·불변 release 정책이 유지되는지 확인한다.
