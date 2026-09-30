# M6 남은 작업 — 상세 컨텍스트 (2026-09-28)

상태: active — 참고/컨텍스트 문서; 결정 기록이 아님

이 문서는 사용자가 직접 읽고 판단하기 위한 한글 문서다. 동일한 영문 문서는
[m6-remaining-work-context-2026-09-28.md](./m6-remaining-work-context-2026-09-28.md)에 있다.

## 이 문서가 필요한 이유

Telegram UX 수정 2건과 fail-closed Review 카드 교체([Next Runtime Steps](../NEXT-RUNTIME-STEPS.md)의
즉시 처리 항목 1~3)는 **2026-09-28 기준 코드 구현이 끝났고 자동 검증까지 통과**했다.

- `npm run build`(`tsc --noEmit`) 타입 오류 없이 통과.
- `npm test`(`vitest run`) 33개 파일 186/186 통과 — 2026-09-07 기준선과 동일.
- 동작은 다음 테스트로 고정되어 있다:
  `tests/exposure/callback-handler.test.ts`, `tests/bot/grammy-bot.test.ts`,
  `tests/review/callback-handler.test.ts`.

자동 테스트로 확보할 수 없는 것은 **실제 Telegram 클라이언트에서의 사용자 수용
(user-visible acceptance)** 과, 애초에 결론이 나지 않은 **제품 차원의 결정**이다.
그것이 항목 4, 5, 6이다. 이 문서는 과거 히스토리를 다시 추적하지 않고도 바로
판단할 수 있도록 전체 맥락을 정리한 것이다.

여기 있는 어떤 내용도 새 발송, 새 파일럿, 타이머 재활성화, 파괴적 파일 삭제를
승인하지 않는다. 항목 4~6은 코드 수정이 아니라 결정과 절차다.

---

## 항목 4 — Review 시작(Review-Start) 성공 기준 확정

### 무엇이 막혀 있나

과거 M6 구현 목표는 Review가 **노출 배치(exposure batch)의 최소 50%에서 시작**되기를
기대했다. 완료된 2026-08-27~09-02 실행에서는 **26개 중 4개(15.4%)** 가 나왔다.
이 목표를 공식적으로 철회하거나 대체한 문서가 없기 때문에, UX 수정을 모두 수용해도
이 지표 하나 때문에 post-pilot 결정은 `revise`로, M6는 미완료로 남는다.

50% 수치 출처: [Pilot Run Closure — 2026-08-27](./pilot-run-closure-2026-08-27.md)에
기록됨 ("과거 M6 구현 목표는 노출 배치의 최소 50%에서 Review 시작을 기대했다. 이번
실행은 4/26(15.4%)였다. 어떤 문서도 이 목표를 공식 철회하지 않았으므로, 이 closure는
게이트를 조용히 바꾸지 않고 revise를 유지한다.").

### "50%"가 무엇의 50%인지 자체가 미정의다 (분모 충돌)

50% 목표는 문서마다 **분모가 서로 다른 하나의 숫자**이며, 원래 게이트는 어느 쪽인지
고정한 적이 없다:

- `Projects/Telegram SRS Bot/M6 Implementation Log.md`는 게이트를 "Review start rate
  >= 50%"로만 적었다. Metric 목록에 "Review Start Rate"가 있으나 분모를 정의하지 않는다.
- `docs/pilot-readiness-gate.md`는 **배치 기준**으로 정의한다:
  "Review start rate: review sessions divided by sent exposure batches"(리뷰 세션 수 ÷
  발송된 노출 배치 수). 이 정의로 **4/26 = 15.4%** 가 나왔고, 모든 상태 문서가 이 숫자를
  인용한다.
- `Projects/Telegram SRS Bot/Event Tracking Spec.md`는 "Review Start Rate"를 **날짜
  기준**으로 정의한다: "Exposure를 받은 날 중 사용자가 Review를 시작한 비율"(노출이 있던
  *날* 중 Review를 한 번이라도 시작한 날의 비율).

이 둘은 같은 지표가 아니다. 배치 기준으로는 발송 26배치 중 4번 시작 = 15.4%. 날짜
기준으로는 노출 7일 중 4번 시작이 서로 다른 4일에 걸쳐 있었다면 약 4/7 ≈ 57%까지도
될 수 있다. 즉 같은 "50%"라는 단어가 매우 다른 두 목표를 가리킬 수 있고, 15.4%와
날짜 기반 비율은 비교 대상이 아니다.

따라서 항목 4는 임계값 유지/대체/재설계를 정하기 **전에 먼저 분모("무엇의 50%인가")를
확정**해야 한다. 정의를 놔둔 채 숫자만 정하면 문서상 충돌이 그대로 남는다.

### 코드 레벨 사실 (2026-09-28 확인)

소스를 읽으면 산문 문서가 암묵적으로 남겨둔 두 가지가 확정된다:

- **50% 값은 런타임 제품 동작에 아무 영향이 없다.** 소스 검색 결과 `reviewStartRate`는
  `src/pilot/simulation.ts`에만 나온다. 플래너·센더·노출/Review 콜백 핸들러·알림 빈도·
  카드 내용 어디에도 없다. 유일한 사용처는 boolean 하나다:

  ```ts
  metrics.mvpReady =
    metrics.dailyExposureDeliveryRate >= 0.95 &&
    metrics.activeDays >= 5 &&
    metrics.reviewStartRate >= 0.5 &&   // 유일한 50% 사용처
    metrics.carryoverStable &&
    allowedWindowViolations === 0 &&
    maxPingsViolations === 0 &&
    duplicateSendViolations === 0;
  ```

  즉 50%는 **성공/준비도 게이트(합격선)** 이지 제품 파라미터가 아니다. 다른 값으로
  바꿔도 봇이 알림을 보내거나 노출하거나 Review를 제공하는 방식은 바뀌지 않고, 오직
  `mvpReady` 판정만 뒤집힌다. Review 시작이 높든 낮든 사용자 경험은 동일하다.

- **코드 자체의 정의는 배치가 아니라 날짜 기준이다.** `calculatePilotMetrics`에서
  `reviewStartRate = totalReviewedDays / days.length`(Review한 날 ÷ 전체 날) — Event
  Tracking Spec의 날짜 기준 정의다. 그런데 종료된 파일럿은 M20 gate 정의의 배치 기준
  숫자(4/26 = 15.4%)로 보고했다. 이것이 분모 충돌의 **코드 레벨 증거**다: 시뮬레이션
  게이트와 파일럿 보고가 같은 것을 재고 있지 않으므로, 15.4%를 코드의 `>= 0.5` 게이트와
  비교하는 것 자체가 서로 다른 단위 비교다.

### 왜 실제로 애매한가

제품 의도는 **선택적이고 압박 없는(optional, low-pressure)** Review다. 최종 피드백은
압박 축에서 설계 목표가 달성됐음을 확인했다: 압박 1/5, "전반적으로 괜찮음", 하루 3회
알림 선호. "배치의 50% Review 시작" 하한선은 선택적 Review 제품과 긴장 관계에 있다.
그 지표를 억지로 끌어올리면 보통 압박을 더해야 하는데, 이는 수용된 low-pressure 결과와
모순된다.

또한 이번 수치에는 교란 요인이 있다. 소스 카드 의미 노출 결함 때문에 pre-reveal 회상이
무효였고, 사라지는 read-only 카드가 상호작용을 위축시켰다. 즉 15.4%는 **이미 코드로
바뀐 UX**에서 측정된 값이다. 과거 수치는 수정된 UX에서의 비율을 깔끔하게 예측하지 못한다.

### 해결 방법 (정의를 먼저 고정한 뒤 임계값 선택)

**0단계 — 분모 확정.** Review 시작률을 발송 배치 기준(M20 gate)으로 잴지, 노출 날짜
기준(Event Tracking Spec)으로 잴지 결정·기록하고, 모든 문서가 그 하나의 정의를 쓰도록
맞춘다. 이게 안 되면 어떤 임계값 숫자도 애매하다.

그다음 임계값을 하나 선택한다(기록):

1. **50% 유지.** 제품을 능동적 매일 리뷰 쪽으로 재포지셔닝하는 경우에만 타당하다.
   알림 압박 증가나 더 강한 CTA가 필요한데, 이는 1/5 압박 결과 및 하루 3회 선호와
   충돌한다. 현재 근거 지지 가장 약함.
2. **정당화된 optional-review 지표로 대체.** "선택적·저압박"에 맞는 축으로 성공을
   정의한다: 예) open rate(이번 실행: 항목 66/84 = 78.6%, 배치 20/26 = 76.9%), 시작
   이후 Review 완료율(이번 실행: 4/4 = 100%), 답변 완료(12/12), 그리고 Review 시작은
   목표치가 아니라 *하한선(floor)* 으로. 근거상 가장 지지되는 선택지이나, 다음 실행 전에
   새 기준과 근거를 문서로 작성해야 한다.
3. **다음 파일럿 전에 CTA 재설계.** 15.4%는 결함 UX에서 측정돼 신뢰할 수 없다고 보고,
   이미 구현된 카드 수정을 배포한 뒤, 새로 측정한 다음에만 기준을 정한다. 브리지 결정이
   필요하다: 다음 실행용 임시 기준을 두거나 "먼저 측정한다"는 명시적 게이트를 둔다.

### 결정 요건

- 이 기준은 다른 기록된 기준과 충돌하면 안 된다(M42/M20 매트릭스와 readiness 스냅샷
  모두 "conflicting criteria"를 향후 파일럿 차단 요소로 명시). 무엇을 택하든 두 문서가
  서로 어긋나지 않도록 milestone/gate 문서에 기입해야 한다.
- Next Runtime Steps의 향후 파일럿 게이트는 이미 "충돌 없는 제품 가설과 성공 기준 정의"를
  요구한다. 항목 4는 이 요구를 충족하는 행위다.

### 결과 기록 위치

- `Projects/Telegram SRS Bot/Event Tracking Spec.md`와
  `docs/pilot-readiness-gate.md` (Review 시작률 분모를 하나로 일치 — 0단계).
- `Projects/Telegram SRS Bot/MVP Milestones.md` (M6 완료 기준).
- `Projects/Telegram SRS Bot/Verification Gates.md` (Gate H 제품 기준).
- `Projects/Telegram SRS Bot/Decision Log.md` (날짜 기입 결정 항목).
- `docs/pilot-run-closure-2026-08-27.md`에 과거 목표가 결정일에 공식 처리(철회/대체/유지)
  되었음을 기재.

### 재사용 가능한 입력값 (완료된 실행에서)

| 지표 | 결과 |
| --- | ---: |
| Opened items | 66/84 (78.6%) |
| open 이벤트가 있는 배치 | 20/26 (76.9%) |
| Review 세션 시작 | 4/26 배치 (15.4%) |
| Review 세션 완료 | 4/4 (100%) |
| Review 답변 | 12/12 |
| 체감 압박 | 1/5 |
| 선호 빈도 | 하루 3회 |

---

## 항목 5 — 무시된(ignored) evidence 트리 삭제 범위 승인

### 무엇이 막혀 있나

파일럿 **데이터베이스** 데이터는 2026-09-07에 이미 삭제됐다(단일 트랜잭션 user-row
삭제, 삭제 후 카운트 0 검증 — closure "Data Deletion" 절 참조). 남아 있는 것은 디스크의
**무시된 로컬 evidence 트리**다:

```
evidence/mvp-20260827-020502-m6-pilot-20260827
```

이 트리 전체를 삭제하려면 **더 넓은 파일시스템 범위에 대한 명시적 승인**이 필요하다.
`evidence/` 트리에는 이번 파일럿 파일만이 아니라 이전 실행의 역사적·기술적 기록도
들어 있기 때문이다.

### 왜 의도적으로 보류했나

- closure 기록은 이 트리가 "역사적·기술적 기록도 포함"하므로 의도적으로 보존했다
  (closure "Data Deletion" 절).
- 이 트리는 closure의 **evidence-integrity 해시**를 뒷받침한다. 이 SHA-256 값들은
  실행 종료에 사용된 집계 파일을 식별한다:

  | 로컬 evidence 파일 | SHA-256 |
  | --- | --- |
  | 34-active-days.txt | 3d31e69d0dd0ce213e294f97c9ffa378a5c1b7d6b215de8dfed9289fcc38ba1d |
  | 35-delivery-reliability.txt | 12d93ed2d1c6c23e1cd8df2befcf34b347c7031975069f326297fd4ceefca136 |
  | 36-review-completion.txt | 97f23abf4e155d408a7b577fe7f9d7078815635d547f77158772687e17b4dad5 |
  | 37-backlog-trend.txt | 07429f7f908087d7077ce11f11ae1854256e88f21f0a986d36688936045e3174 |
  | M46-DAILY-PILOT-LOG.md | 7e75714555a383e409d73a7a4c97270de0bc4507f491f7ef22d609464dbdf616 |
  | M46-FINAL-METRICS.md | 3db0b8e6ea875c2bd9c8113b518a5fce6ad0652d243d27258a6a5e173b0ae932 |
  | M20-DECISION.md | 8897941ea45f10950379b83c60cb3730c2807d9189747cc72c6e58d48aa01071 |

  파일을 삭제하면 이 해시들을 검증할 수 없게 된다. 이는 의도적이고 승인된 선택일
  때만 허용된다.

### 내려야 할 결정

하나 선택 후 날짜와 함께 기록한다:

1. **이번 파일럿 하위폴더만 삭제**(`.../mvp-20260827-020502-m6-pilot-20260827`), 다른
   역사적 evidence는 보존. 범위가 가장 좁음. 그래도 이번 실행의 로컬 해시 검증 가능성은
   사라짐.
2. **무시된 `evidence/` 트리 전체 삭제.** 범위가 가장 넓음. 트리 내 어떤 역사적·기술적
   기록도 더 이상 필요 없다는 명시적 승인 필요.
3. **트리 보존.** 삭제하지 않음. "purge 승인 보류" 항목을 보존을 선택함으로써 닫는다.
   해시 검증 가능성과 역사적 기록이 유지됨.

### 안전 유의사항

- `evidence/`는 git-ignore 대상(커밋된 적 없음)이라 삭제해도 버전 히스토리는 건드리지
  않는다 — 하지만 디스크상으로는 **되돌릴 수 없고** export/backup도 없다(closure에서
  export나 raw backup을 만들지 않았음을 명시).
- 이는 파괴적이고 되돌리기 어려운 파일시스템 작업이다. 위 범위 선택이 먼저 기록되지
  않으면 실행해서는 안 된다.
- 봇 폴링은 활성이지만 명령·콜백만 처리한다. 파일럿 타이머는 여전히 비활성이고
  planner/sender 타이머도 설치되지 않았으므로, 어떤 프로세스도 evidence 트리를
  기록하거나 다시 만들지 않는다.

### 결과 기록 위치

- `docs/pilot-run-closure-2026-08-27.md`의 "Data Deletion" / "Evidence Integrity" 절
  (선택한 범위와 날짜 기재; 삭제한 경우 로컬 해시 검증이 의도적으로 더 이상 불가능함을
  명시).
- `Projects/Telegram SRS Bot/Decision Log.md` (날짜 기입 항목).
- `NEXT-RUNTIME-STEPS.md` 4번 섹션(해결되면 "purge 승인 보류" 갭 제거).

---

## 항목 6 — 날짜 기입된 운영자 stop drill 완료

### 무엇이 막혀 있나

**향후 무인(unattended) 파일럿** 전에는 날짜가 기입된 운영자 stop drill을 완료해야 한다.
완료된 실행은 코디네이터의 자동 종료(end-boundary shutdown)에 의존했는데, 이는 drill을
**대체하지 않는다**(closure "Evidence Gaps And Follow-up": "자동 종료가 drill을 대체하지
않는다").

### drill의 현재 상태

- stop-drill 절차와 pass/fail 기준은 [M44 Operator Stop Drill](./operator-stop-drill.md)에
  이미 존재한다.
- 이전 전체 drill은 **약 29초**에 통과했다(10분 기준보다 훨씬 빠름). 사용자 paused,
  폴링 중지, sender risk 0, 대기 배치는 잠금 해제·미발송 상태 유지. 증거:
  `evidence/mvp-20260717-142442-m21-reconciliation/STOP-DRILL.md`.
- readiness 스냅샷은 현재 stop 기록을 "날짜 기입된 dry review + pause-guard 증명이며,
  완전한 프로세스 중지 타이밍은 이전 29초 drill에서 온다"고 기록한다. 즉 가장 최근
  산출물은 dry review이지, 다음 실행 조건을 위한 새 날짜 기입 live drill이 아니다.

### 왜 옛 drill 재사용이 아니라 새 drill이 필요한가

- 29초 drill은 완료된 파일럿과 2026-09-07 UX 코드 개정보다 앞선다. 향후 무인 실행은
  새로운 조건을 도입한다(특히 `Linger=no` 경계 — 호스트가 로그아웃/재부팅과 독립적으로
  동작한다는 증명이 아직 없음).
- stop drill은 파일럿 중 stop 트리거가 발생할 때마다, 그리고 새 실행의 첫 발송 전에
  dry review로 다시 실행해야 한다(M44 "When To Run").

### "완료"의 모습 (M44 pass 기준)

새 evidence 폴더에 날짜 기입 증거와 함께 아래 모두 참이어야 한다:

- 총 소요 시간 ≤ 10분;
- 파일럿 사용자 상태가 DB에서 paused로 확인됨;
- 봇 프로세스가 중지됐거나 실행 중이 아님이 확인됨;
- 새 M20 결정 없이 stop 이후 새 발송이 없음;
- 증거 보존(`STOP-DRILL.md`, `/pause` 스크린샷 또는 redacted 로그, DB paused 스냅샷,
  운영자 메모, 발송 위험이 drill을 유발한 경우 sender 진단).

### 의존성·순서 유의사항

- live drill은 실제 Telegram 계정에서 `/pause`를 보내고 DB 상태를 확인한다. 따라서
  현재 비활성 상태인 live 봇/DB 컨텍스트가 필요하다. drill을 위해 폴링을 재활성화하는
  것 자체가 향후 실행 준비의 일부이며 새 날짜 기입 승인이 필요하다 — 부수 효과로
  켜지 말 것.
- 항목 6은 `NEXT-RUNTIME-STEPS.md` 5번 섹션의 "향후 파일럿 게이트" 준비의 일부로,
  linger 결정과 함께 자연스럽게 수행되며 단독으로 하지 않는다.

### 결과 기록 위치

- [M44 Operator Stop Drill](./operator-stop-drill.md)의 "Timer Record"와
  "Required Evidence" 블록을 날짜 기입 실행으로 채움.
- `Projects/Telegram SRS Bot/M44 Implementation Log.md` (로그 갱신이 타당하면).
- `docs/mvp-readiness-snapshot.md`의 "Pending" 목록(새 날짜 기입 drill 통과 시
  stop-drill 항목 제거).

---

## 요약 표

| 항목 | 유형 | 막힌 지점 | 막히지 않은 것 |
| --- | --- | --- | --- |
| 4 Review-start 기준 | 제품 결정 | 분모 확정 후 충돌 없는 임계값 선택·기록 | 코드 (UX 수정 완료) |
| 5 evidence 트리 삭제 | 파괴적 작업 승인 | 명시적 파일시스템 범위 선택·날짜 기록 | DB 데이터 (이미 삭제) |
| 6 날짜 기입 stop drill | 운영자 절차 | 다음 실행 조건용 새 날짜 기입 live drill | 절차 문서 (M44 존재) |

항목 4~6 중 어느 것도 코드 변경이 아니다. 항목 1~3(코드)은 2026-09-28 기준 완료이며
186/186으로 green이다. M6 수용까지 남은 경로는: 실제 클라이언트에서 UX 수정 확인,
항목 4 결정, 항목 5 결정, 그리고 새 날짜 기입 파일럿 승인의 일부로 항목 6 수행이다.

## 참고 문서

- [Next Runtime Steps](../NEXT-RUNTIME-STEPS.md)
- [영문판 M6 Remaining Work Context](./m6-remaining-work-context-2026-09-28.md)
- [Pilot Run Closure — 2026-08-27](./pilot-run-closure-2026-08-27.md)
- [MVP Readiness Snapshot](./mvp-readiness-snapshot.md)
- [M44 Operator Stop Drill](./operator-stop-drill.md)
- [M42 Pre-M20 Operator Decision Matrix](./operator-decision-matrix.md)
- [Verification Gates](../Projects/Telegram%20SRS%20Bot/Verification%20Gates.md)
- [MVP Milestones](../Projects/Telegram%20SRS%20Bot/MVP%20Milestones.md)
