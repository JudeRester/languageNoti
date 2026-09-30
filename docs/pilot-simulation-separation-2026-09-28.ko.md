# 파일럿 시뮬레이션(`src/pilot/simulation.ts`)의 제품 소스 트리 분리 분석 — 2026-09-28

본 문서는 `src/pilot/simulation.ts`를 제품 소스 트리(`src/`)에서 왜, 어떻게 분리해야 하는지, 그리고 그 과정의 트레이드오프와 위험을 기술한다. 분석과 권고만 담으며, 실제 이동/편집은 수행하지 않는다.

이 문서에 적힌 모든 사실은 2026-09-28 리포지터리 상태를 직접 읽어 확인한 것이다.

## 0. 확인된 사실 (직접 검증)

- `src/pilot/`에는 파일이 `simulation.ts` 하나뿐이다(glob 결과 단일 파일). 약 400줄.
- 이 파일은 제품 런타임 코드가 아니다. 7일 파일럿 시뮬레이터(`runSevenDaySimulation`)와 준비도 지표 계산기(`calculatePilotMetrics`), 요약 문자열 생성기(`describePilotSimulation`)로 구성된다.
- `calculatePilotMetrics`는 여러 임계값을 AND로 묶어 `mvpReady` boolean을 만든다. 그 조건 중 하나가 `metrics.reviewStartRate >= 0.5`이다. 나머지 조건은 `dailyExposureDeliveryRate >= 0.95`, `activeDays >= 5`, `carryoverStable`, 그리고 세 종류의 위반 카운트가 0일 것.
- `reviewStartRate`라는 지표 이름은 코드베이스 전체에서 이 파일에만 존재한다. 플래너, 센더, 콜백 핸들러, 알림 빈도, 메시지 내용 어디에도 이 값이 흘러들지 않는다. 즉 런타임 봇 동작에 대한 영향이 0이다.
- 이 파일의 `reviewStartRate`는 **날짜 기준**이다: `totalReviewedDays / days.length`(Review가 한 건이라도 있었던 날 수 ÷ 전체 날 수). 반면 파일럿 종료 보고서와 `docs/pilot-readiness-gate.md`는 **배치 기준**(review sessions ÷ sent batches = 4/26 = 15.4%)으로 보고했다. 두 정의의 분모가 다르며, 이 충돌은 아직 확정되지 않았다.
- 이 파일은 실제 제품 로직을 import 한다:
  - `planExposureBatches` — `../scheduler/planner.js`
  - `selectNextExposureCandidates` — `../carryover/priority-selector.js`
  - 타입: `../domain/types.js`, `../carryover/types.js`, `../time/local-date.js`
  - (기본값 `../domain/defaults.js`는 본 리포지터리 현재 시점의 `simulation.ts` import 목록에는 나타나지 않았다. import 목록은 위 다섯 모듈이다. 이 점은 아래 §2 그래프에 반영했다.)
- 테스트는 `tests/pilot/simulation.test.ts`가 `describePilotSimulation`, `runSevenDaySimulation`를 import 하여 2개 케이스를 실행한다.

## 1. 문제 정의: 준비도 판정 도구를 `src/`에 두면 왜 실제 혼란이 생기는가

`src/`는 관례상 "제품 런타임 코드"의 위치다. 여기에 준비도 **판정 도구**가 섞여 있으면, 코드를 읽는 사람은 위치만 보고 그 파일이 봇의 실제 동작에 관여한다고 합리적으로 오해한다.

구체적 예시(50% 임계값):

- 독자가 `src/pilot/simulation.ts`에서 `metrics.reviewStartRate >= 0.5`를 본다.
- `src/` 안에 있으므로, 독자는 "Review 시작률이 50% 미만이면 봇이 무언가를 다르게 한다(예: 알림을 더 보낸다, Review를 강제한다, 노출 빈도를 바꾼다)"고 추론한다.
- 그러나 실제로 이 `0.5`는 오직 시뮬레이터의 `mvpReady` boolean 한 개만 좌우한다. 플래너·센더·콜백·알림 빈도·메시지 내용 어디에도 영향이 없다.

즉 위치가 잘못된 신호를 보낸다. 이 오해는 단순한 미관 문제가 아니라 다음과 같은 실제 비용을 만든다.

- **잘못된 코드 감사**: 리뷰어가 "런타임에 하드코딩된 50% 게이트"라고 오탐하여 없는 버그를 조사한다.
- **잘못된 릴리스 판단 연결**: 문서(`m38`, `m20`, `pilot-run-closure`)에서 이미 지적했듯, 이 `reviewStartRate`는 배치 기준 15.4%와 정의가 다르다. 코드가 `src/` 안에 있으면 이 시뮬레이션 지표가 제품 성공 기준의 정본인 것처럼 오인되기 쉽다.
- **테스트/빌드 표면 오염**: 제품 타입 컨트랙트를 바꾸면 시뮬레이터도 함께 컴파일 대상이 되어, 제품 변경의 영향 반경을 실제보다 넓게 보이게 한다.

핵심: 이 파일은 "제품이 무엇을 하는가"가 아니라 "우리가 준비되었다고 부를 조건이 무엇인가"를 인코딩한 도구다. 도구는 도구 위치에 있어야 신호가 정확해진다.

## 2. 실제 의존 관계 (양방향 검증된 import 그래프)

방향 A — `src/pilot/simulation.ts`가 의존하는 제품 코드 (나가는 화살표):

```
src/pilot/simulation.ts
  ├─ import  ../scheduler/planner.js        (planExposureBatches)
  ├─ import  ../carryover/priority-selector.js (selectNextExposureCandidates)
  ├─ import type ../domain/types.js         (UserSettingsRecord)
  ├─ import type ../carryover/types.js      (CandidateVocabularyItem, CarryoverItem, ReviewSignal)
  └─ import type ../time/local-date.js      (localDateTimeToUtc, LocalDate)
```

방향 B — `src/pilot/`에 의존하는 코드 (들어오는 화살표):

```
tests/pilot/simulation.test.ts
  └─ import ../../src/pilot/simulation.js   (describePilotSimulation, runSevenDaySimulation)
```

전체 리포지터리에서 `pilot/simulation`(코드 참조)을 import 하는 파일은 **테스트 파일 단 하나**다:

- `tests/pilot/simulation.test.ts`

그 외 `src/pilot/simulation.ts`를 언급하는 곳은 전부 **문서 텍스트**이며 코드 import가 아니다:

- `docs/m6-remaining-work-context-2026-09-28.md`
- `docs/m6-remaining-work-context-2026-09-28.ko.md`
- `docs/pilot-readiness-gate.md`
- `docs/mvp-readiness-snapshot.md`
- `docs/pilot-run-closure-2026-08-27.md`
- `docs/architecture.md`
- `Projects/Telegram SRS Bot/M6 Implementation Log.md`
- `Projects/Telegram SRS Bot/Event Tracking Spec.md`
- `Projects/Telegram SRS Bot/Decision Log.md`

`src/jobs/` 확인: 디렉터리에는 `pilot-coordinate-once.ts`가 있으나 이것은 별개의 런타임 코디네이터이며, import는 `../app.js`, `../config/env.js`, `./sender-run-exit.js`뿐이다. `simulation.ts`를 import 하지 않는다. 나머지 job(`plan-once`, `send-once`, `exposure-once`, `preflight`, `de-ko-synthetic-canary`, `sender-run-exit`, `preflight-checks`)도 마찬가지다.

`package.json` 확인: 어떤 npm 스크립트도 `simulation.ts`를 실행하지 않는다. `pilot:coordinate`는 `src/jobs/pilot-coordinate-once.ts`를 실행하는 것으로 시뮬레이터와 무관하다. 시뮬레이션은 오직 `vitest run`(=`npm test`)을 통해 테스트에서만 실행된다.

**결론(안전성 판정)**: 제품 런타임 코드는 `src/pilot/`에 전혀 의존하지 않는다. 의존 방향은 완전히 일방향(simulation → product)이다. 따라서 파일을 옮겨도 제품 런타임은 깨지지 않는다. 유일하게 조정이 필요한 것은 테스트 파일의 import 경로와 tsconfig의 컴파일 포함 범위다.

## 3. 분리 옵션 (정직한 트레이드오프)

### 옵션 (i) — `src/` 밖의 최상위 디렉터리(`tools/` 또는 `simulation/`)로 이동

내용: `src/pilot/simulation.ts` → 예를 들어 `tools/pilot/simulation.ts`로 이동. 테스트도 `tests/pilot/`에 두거나 도구 옆으로 옮긴다.

- 무엇이 깨지나:
  - `tests/pilot/simulation.test.ts`의 import 경로(`../../src/pilot/simulation.js`)가 새 경로를 가리키도록 바뀌어야 한다.
  - `simulation.ts` 내부의 제품 import는 `../scheduler/...`가 아니라 새 상대경로(예: `../../src/scheduler/...`)로 바뀌어야 한다. (경로 깊이가 바뀌므로 다섯 개 import 전부 조정.)
  - `tsconfig.json`의 `include`가 현재 `["src/**/*.ts", "tests/**/*.ts"]`이므로, `tools/**/*.ts`(또는 선택한 이름)를 포함하도록 추가해야 타입 체크가 유지된다. 또는 도구용 별도 tsconfig를 둔다.
- 마이그레이션 노력: 중간. 파일 이동 + import 경로 5개 + 테스트 import 1개 + tsconfig include 1항목.
- 제거되는 위험: `src/`가 "제품 런타임"이라는 신호가 다시 정확해진다. §1의 50% 오해가 위치 차원에서 해소된다. 제품 빌드/영향 반경 계산이 도구를 배제한다(별도 tsconfig 사용 시).

### 옵션 (ii) — 위치는 유지, 이름/주석으로 표시하고 임계값 상수를 격리

내용: 파일을 옮기지 않되, 파일 상단에 "제품 런타임 아님/판정 도구" 주석을 명시하고, `0.5`·`0.95`·`5` 같은 임계값을 이름 있는 상수(예: `SIMULATION_READINESS_THRESHOLDS`)로 뽑아 "이것은 시뮬레이션 게이트 전용"임을 코드로 드러낸다.

- 무엇이 깨지나: 거의 없음. import 경로·tsconfig·테스트 경로 변경 불필요. 동작 불변.
- 마이그레이션 노력: 낮음. 주석 + 상수 리팩터링만.
- 제거되는 위험: 부분적. 상수에 이름이 붙어 "런타임 게이트가 아니다"라는 코드 내 신호는 강해진다. 그러나 **여전히 `src/` 안에 있으므로** 위치가 주는 오해는 남는다. 근본 신호 문제를 완화할 뿐 없애지 못한다.

### 옵션 (iii) — 삭제하고 실제 파일럿 증거에 의존

내용: 시뮬레이터와 테스트를 삭제하고, 준비도 판단은 실제 파일럿 런타임 증거(DB 데이터, 이벤트 로그, 종료 보고서)로만 한다.

- 무엇이 깨지나: `tests/pilot/simulation.test.ts` 삭제(2개 테스트 감소). `describePilotSimulation`/`runSevenDaySimulation`를 참조하는 코드는 없으므로 런타임 영향 없음. 단, 이 시뮬레이터를 문서에서 정의 근거로 인용한 서술들이 무효화되어 문서 정리가 필요.
- 마이그레이션 노력: 낮음(삭제 자체는 쉬움). 다만 문서/스펙에서의 참조 정리 비용 발생.
- 제거되는 위험: 상충하는 두 번째 `reviewStartRate` 정의(날짜 기준)가 사라져 §5의 분모 충돌 표면이 줄어든다. 그러나 오프라인에서 플래너/캐리오버 회귀를 값싸게 검증하던 수단을 잃는다. 시뮬레이터는 실제 제품 로직을 호출하므로, 회귀 탐지의 저비용 안전망 역할을 겸하고 있다. 삭제는 이 안전망을 포기하는 결정이다.

## 4. 권고안 + 근거

권고: **옵션 (i) — `src/` 밖의 `tools/`(또는 `simulation/`)로 이동.**

근거: 문제의 본질은 "판정 도구가 제품 런타임 위치에 있어 잘못된 신호를 준다"는 것이다. 옵션 (ii)는 신호를 완화하지만 위치라는 근본 원인을 남기고, 옵션 (iii)는 신호 문제를 해결하되 실제 제품 로직을 오프라인에서 검증하는 유용한 안전망을 파괴한다. 옵션 (i)만이 (a) 위치 신호를 근본적으로 바로잡고, (b) 시뮬레이터가 실제 플래너/캐리오버 로직을 그대로 호출하는 회귀 검증 가치를 그대로 보존하며, (c) 제품 런타임이 `src/pilot/`에 전혀 의존하지 않는다는 검증된 사실 덕분에 런타임을 깨지 않는다. 조정 비용(import 경로와 tsconfig include)은 작고 국소적이다.

## 5. 실행 단계 (권고안 = 옵션 i, 순서 고정)

아래는 계획이며, 본 문서에서는 실행하지 않는다.

1. `tools/pilot/` 디렉터리를 만들고 `src/pilot/simulation.ts`를 `tools/pilot/simulation.ts`로 이동한다.
2. 이동한 파일 내부의 다섯 개 제품 import 상대경로를 새 깊이에 맞게 수정한다(`../scheduler/planner.js` → `../../src/scheduler/planner.js` 형태 등). 로직·상수는 손대지 않는다.
3. 테스트를 도구 옆(예: `tools/pilot/simulation.test.ts`) 또는 기존 `tests/pilot/`에 두되, `tests/pilot/simulation.test.ts`의 import 경로를 새 위치로 갱신한다.
4. `tsconfig.json`의 `include`에 도구 경로를 반영한다. 두 가지 중 택1:
   - 기존 tsconfig에 `"tools/**/*.ts"`를 추가(단일 컴파일 유지), 또는
   - 도구 전용 `tsconfig.tools.json`을 만들어 제품 빌드에서 도구를 배제(영향 반경 최소화). 후자를 권장.
5. 검증 명령을 순서대로 재실행한다:
   - `npm run build` (= `tsc --noEmit`) — 경로/타입이 여전히 맞는지.
   - `npx vitest run` (= `npm test`) — 시뮬레이션 2개 테스트 포함 전체가 통과하는지(기준선 186/186 유지).
   - `./scripts/static-contract-audit.sh` — 정적 컨트랙트 감사 0 실패/0 경고 유지.
6. 시뮬레이터를 문서에서 참조하는 경로 문자열(`src/pilot/simulation.ts`)이 있는 문서들(§2 목록)을 새 경로로 갱신할지 별도 판단한다. 이는 코드 이동과 분리된 문서 정리 작업이다.

## 6. 하지 말아야 할 것

- **제품 로직을 포크/복제하지 말 것.** `simulation.ts`는 `planExposureBatches`와 `selectNextExposureCandidates` 등 **실제 제품 로직**을 직접 호출한다. 이 호출이 바로 시뮬레이터의 회귀 검증 가치의 원천이다. 분리하면서 이 함수들을 도구 쪽으로 복사하거나 재구현하면, 제품과 시뮬레이션의 동작이 갈라져(drift) 시뮬레이션이 더 이상 제품을 검증하지 못하게 된다. 반드시 `src/`의 원본을 import 하는 관계를 유지해야 한다.
- 임계값(`0.5`, `0.95`, `5` 등)의 숫자 자체를 이동 과정에서 바꾸지 말 것. 이동은 위치 문제만 다루며, 값 변경은 별개의 제품 판단이다.
- tsconfig에서 도구를 배제하되 테스트가 도구를 타입 체크/실행하지 못하게 만들지 말 것. 별도 tsconfig를 쓰면 테스트 경로가 도구를 여전히 볼 수 있도록 구성해야 한다.

## 7. 미해결 결정과의 관계

파일을 옮기는 것만으로 **Review 시작률 분모 충돌은 해결되지 않는다.** 시뮬레이터는 날짜 기준(`totalReviewedDays / days.length`)을, `docs/pilot-readiness-gate.md`와 파일럿 종료 보고서는 배치 기준(review sessions ÷ sent batches = 4/26 = 15.4%)을 쓴다. 어느 분모가 정본인지, 그리고 50%라는 성공 임계값을 유지할지 여부는 **제품 판단 사안**이며, 이 파일의 물리적 위치와 독립적이다. 분리는 "이 지표가 런타임 동작이 아니라 판정 도구용"이라는 신호를 바로잡을 뿐, 지표 정의 자체를 확정하지 않는다. 분모 확정은 `docs/m6-remaining-work-context-2026-09-28.md`(및 그 한국어판) 항목 4의 별도 결정으로 남긴다.
