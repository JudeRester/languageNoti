# 문서 구조 리뷰 (2026-09-28)

상태: active — 리뷰 결과 및 권고; 일부 항목 실행 완료 (아래 "실행 현황" 참조)

파일 수를 직접 집계하고 색인·상태 라벨을 읽어서 작성했다. 권고안 중 파일 이동/삭제는
아직 실행하지 않았다.

## 측정 결과

| 구분 | 개수 |
| --- | ---: |
| `docs/*.md` | 74 |
| `Projects/**/*.md` | 107 |
| 루트 `*.md` | 2 |
| **합계** | **183** |

내부 구성:

| 분류 | 개수 | 비율 |
| --- | ---: | ---: |
| M-번호 구현 로그 (`Projects/M* Implementation Log.md`) | 87 | 48% |
| M-번호 접두 문서 (`docs/m<NN>-*.md`) | 59 | 32% |
| 제품/운영 문서 (번호 없음) | 37 | 20% |

**문서의 80%가 과거 작업 항목 기록이다.** 색인(`docs/README.md`)은 이미
"M14-M86은 역사적 작업 ID이며 제품 진행률이 아니다"라고 경고하고 있다. 즉 문제를
인지한 상태로 방치돼 있다.

## 잘 되어 있는 점

그대로 유지할 것:

- `docs/README.md`의 **Authority Order** — 충돌 시 판단 순서가 1~6으로 명시돼 있다.
  대규모 문서군에서 이게 없으면 어떤 문서가 맞는지 알 수 없다.
- **Numbering Model** 절 — 세 가지 번호 체계(M0-M5 제품, M7-M13 기술, M6 릴리스,
  M14-M86 작업ID)가 섞였다는 사실을 명시한다.
- **Status Labels** 정의 (`active`/`current`/`draft`/`historical`/`superseded`).
- 단일 진입점 분리: 상태는 readiness snapshot, 명령은 NEXT-RUNTIME-STEPS.

## 발견한 문제

### 1. "Active Operator Documents" 목록에 historical 문서가 섞여 있다

`docs/README.md`의 Active 목록 24개 항목 중 최소 3개가 과거 기록이다:

- `Pilot Run Closure — 2026-08-19` — 종료된 이전 실행 기록
- `Pilot Run Closure — 2026-08-27` — 종료된 실행 기록
- `Pilot Run Start — 2026-08-27` — 항목 자체에 "historical activation record"라고 적혀 있다

"Active"인데 내용이 historical이면 라벨의 의미가 사라진다.

권고: Active 목록을 **지금 실행/참조하는 문서**로 한정하고, 종료된 실행 기록은
별도 `Run History` 절로 분리.

### 2. 상시 운영 문서가 과거 작업 번호를 파일명에 갖고 있다

계속 쓰는 운영 참조 문서인데 이름이 작업 ID다:

| 현재 파일명 | 실제 역할 |
| --- | --- |
| `m21-runtime-evidence-queries.md` | 증거 SQL 질의 모음 (상시) |
| `m34-sender-state-diagnostics.md` | 발송 상태 진단 (상시) |
| `m44-operator-stop-drill.md` | 정지 훈련 절차 (상시) |
| `m37-evidence-pack-audit.md` | 증거 감사 절차 (상시) |
| `m18-mvp-smoke-checklist.md` | 스모크 체크리스트 (상시) |
| `m20-pilot-readiness-gate.md` | 준비도 게이트 (상시) |
| `m42-pre-m20-operator-decision-matrix.md` | 운영자 결정 매트릭스 (상시) |
| `m46-pilot-daily-evidence.md` | 일일 증거 양식 (상시) |
| `m6-pilot-runbook.md` | 파일럿 런북 (상시) |

번호가 클수록 최신이라고 오해하기 쉽다. 실제로 색인이 "파일 번호가 가장 큰 문서가
아니라 readiness snapshot으로 판단한다"고 따로 해명해야 하는 상태다.

권고: 역할 기반 이름으로 변경하고 과거 번호는 문서 안에 "원 작업 ID: M21"로 보존.
예) `m21-runtime-evidence-queries.md` → `runtime-evidence-queries.md`.
(이번 리뷰에서 새로 만든 `architecture.md`가 이 규칙의 시범 적용이다.)

### 3. 아키텍처 문서가 분산되어 관계가 명시되지 않았다

세 문서가 "아키텍처"를 나눠 갖고 있었고, 서로의 역할을 선언하지 않았다:

| 문서 | 실제 내용 |
| --- | --- |
| `Projects/.../Technical Architecture.md` | 스택 선택 근거·대안 (ADR 성격) |
| `docs/system-flow-and-architecture.md` | 런타임 스냅샷·흐름도 |
| (없었음) | **코드 구조·레이어·확장 지점** |

세 번째가 공백이었다. 이번에 `docs/architecture.md`로 작성하고, 세 문서 상단에
역할 분담 표를 넣어 해결했다.

### 4. 상태 라벨이 정의된 5종을 벗어난다

정의: `active`/`current`/`draft`/`historical`/`superseded`.

실제 사용된 값에는 `verified 2026-07-17`, `accepted — latest review Yellow / conditional GO`,
`post-pilot revise; M6 incomplete`, `context/reference — not a decision record`,
`draft — pilot measurement contract` 등이 섞여 있다.

권고: `Status:` 첫 토큰은 정의된 5종으로 고정하고, 부가 설명은 그 뒤에 붙인다.
예) `Status: active — verified 2026-07-17`.

### 5. `Technical Architecture.md`에 사실과 다른 내용이 남아 있다

- "It depends on a local Node/npm runtime that is **not currently available in this
  workspace**" — 실제로는 Node v22.23.1, npm 12.0.2가 설치되어 동작한다.
- "Scheduler trigger: **undecided**" — 이후 M33에서 좁은 범위(고정 1인 파일럿
  코디네이터)가 결정·검증되었다.

권고: 두 줄을 현재 사실로 갱신. (이번 리뷰 범위에서는 지적만 하고 미수정 —
스택 결정 문서라 소유자 확인이 낫다.)

### 6. 구현 로그 87개가 색인되지 않은 채 남아 있다

개별 색인이 없는 것은 오히려 적절하다(노이즈 방지). 문제는 **보존 정책이 없다**는 점이다.
지금은 "지우지도 정리하지도 않은" 상태다.

권고: `Projects/Telegram SRS Bot/logs/`(또는 `archive/`)로 이동해 물리적으로 분리하고,
디렉터리 README에 "역사적 작업 기록, 제품 상태 판단에 사용하지 않음"을 한 번만 명시.
파일 내용은 변경하지 않는다.

## 권고 우선순위

| 순위 | 항목 | 비용 | 위험 |
| --- | --- | --- | --- |
| 1 | Active 목록에서 historical 분리 (문제 1) | 낮음 | 없음 |
| 2 | `Status:` 첫 토큰 정규화 (문제 4) | 낮음 | 없음 |
| 3 | `Technical Architecture.md` 사실 갱신 (문제 5) | 낮음 | 없음 (소유자 확인 권장) |
| 4 | 구현 로그 87개 하위 디렉터리로 이동 (문제 6) | 중간 | 링크 깨짐 — 참조 확인 필요 |
| 5 | 상시 문서 파일명 변경 (문제 2) | 높음 | 링크 다수 깨짐 — 일괄 교체 필요 |

1~3은 즉시 실행 가능하다. 4~5는 파일 이동/이름 변경이라 기존 링크를 함께 고쳐야
하므로 별도 승인 후 진행하는 것이 맞다.

## 이번에 실제로 반영한 것

- `docs/architecture.md` 신규 작성 (문제 3 해결).
- 아키텍처 3문서의 역할 분담 표 명시.
- 이 리뷰 문서 작성.

## 실행 현황 (2026-09-28 갱신)

승인 후 아래 항목을 실행했다.

| 권고 | 항목 | 상태 |
| --- | --- | --- |
| 문제 2 / 순위 5 | 상시 운영 문서 13개를 역할 기반 이름으로 `git mv` (예: `m38-mvp-readiness-snapshot.md` → `mvp-readiness-snapshot.md`). 각 파일 상단에 `원 작업 ID: M<NN>` 보존. | **DONE** |
| 문제 4 / 순위 2 | 모든 비-로그 문서의 `Status:` 첫 토큰을 정의된 5종(`active`/`current`/`draft`/`historical`/`superseded`)으로 정규화. 부가 설명은 em dash 뒤로 이동. | **DONE** |
| 문제 6 / 순위 4 | 구현 로그 87개를 `Projects/Telegram SRS Bot/logs/`로 `git mv` 이동하고 디렉터리 README 추가. 파일 내용은 미변경. | **DONE** |
| — | 하드코딩된 스크립트 참조(`static-contract-audit.sh`) 및 저장소 전역 링크를 새 파일명으로 갱신. | **DONE** |
| — | `ALLOWED_TELEGRAM_USER_IDS` allowlist 환경변수를 `README.md`·`docs/linux-runtime-standard.md`에 문서화. | **DONE** |
| — | `docs/README.md` 색인을 새 파일명·`logs/` 위치·신규 문서 링크로 갱신. | **DONE** |
| 문제 1 / 순위 1 | Active 목록에서 historical(파일럿 실행 기록) 분리 → `Run History` 절. | **DONE** (색인에 이미 반영됨) |
| 문제 3 | `docs/architecture.md` 신규 작성 + 아키텍처 3문서 역할 분담. | **DONE** |
| 문제 5 / 순위 3 | `Technical Architecture.md`의 사실과 다른 두 줄(Node 미가용, scheduler undecided) 갱신. | **PENDING** — 스택 결정 문서라 소유자 확인 후 진행 권장. |

참고: 위 "발견한 문제 / 권고 우선순위"의 문제 2 표에 나오는 파일명은 변경 **이전**의
이름을 그대로 보존한 것이다(무엇을 바꿨는지 대조용).

## 참고

- [Documentation Index](./README.md)
- [제품 아키텍처 (코드 구조)](./architecture.md)
- [MVP Readiness Snapshot](./mvp-readiness-snapshot.md)
