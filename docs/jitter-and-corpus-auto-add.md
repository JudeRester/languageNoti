# 발송 지터 · 코퍼스 자동 추가 · 언어 선택

> 2026-10-02 safety update: shadow import는 사용자 노출 또는 자동 단어장 등록을
> 승인하지 않는다. `CorpusExposureSource`는 명시적으로 `active`인 릴리스만
> 사용한다. 이 문서 아래의 2026-09-29 shadow 자동 등록 실측은 당시 동작의
> 역사적 기록이며 현재 정책이 아니다.

이 문서는 2026-09-29에 추가된 세 기능을 설명한다. 모든 사실은 리포지터리 코드를
직접 읽고 발송 테스트로 확인한 것이다.

## 1. 발송 시각 지터 (EXPOSURE_JITTER_MINUTES)

발송 슬롯 시각의 예측 가능성을 낮추기 위한 랜덤 오프셋(지터)이다.

- 기본값은 **0(off)** 이며, 0이면 기존의 결정론적 정규 슬롯과 **완전히 동일**하다.
- `EXPOSURE_JITTER_MINUTES > 0`이면 각 슬롯을 `[-N, +N]`분 범위에서 이동시키되,
  **허용 시간대(window)를 벗어나지 않고 이웃 슬롯을 넘지 않도록 clamp**한다. 슬롯
  순서와 최소 간격 하한이 보존된다.
- 랜덤 소스는 주입 가능(`random: () => number`)해서 테스트에서 결정론적으로 검증한다.
  기본은 `Math.random`.
- 구현: `src/scheduler/planner.ts`의 `calculateScheduledTimes` / `planExposureBatches`,
  `src/scheduler/daily-planner-runner.ts`(deps.jitterMinutes/random), `src/config/env.ts`,
  `src/app.ts`(env → runner 주입). 검증: `tests/scheduler/planner.test.ts`,
  `tests/config/env.test.ts`.
- 결정 기록: `Projects/Telegram SRS Bot/Decision Log.md`의 "결정 갱신 (2026-09-29):
  지터(랜덤 오프셋) 재도입" 항목. 이는 이전의 "랜덤 오프셋 미채택" 결정을 갱신한 것이다.

## 2. 참조 코퍼스 (reference corpus) — 배치 다운로드 → shadow 적재 → wordfreq 노출

코퍼스는 **참조(reference)** 로 다룬다. 수만 개 단어를 개인 단어장에 통째로 복사하지
않고, `corpus_*` 테이블에 immutable `shadow`로 적재한 뒤, 학습(노출)된 단어만
개인 `vocabulary_items`에 provenance와 함께 기록한다.

### 2.1 배치 다운로드

코퍼스 릴리스 저장소(`git.caja-pasatiempos.com/jude/corpus-de`)는 **비공개**다.
`CORPUS_TOKEN`(저장소 read 권한 토큰)을 환경에 두면 받는다. 토큰은 환경에서만 읽고
추적되는 파일에 절대 쓰지 않는다.

```bash
# 최신 1개
CORPUS_TOKEN=... npm run corpus:fetch:release
# 전체 (68개 릴리스, ~1.17GB)
CORPUS_TOKEN=... npm run corpus:fetch:release -- --all
```

받은 파일은 **git-ignore되는** `data/corpus/downloads/<tag>/`에 저장된다
(`records.jsonl`은 릴리스당 3~18MB라 커밋하지 않는다 — README 정책 준수).

### 2.2 참조 테이블 적재 (shadow import)

```bash
# 특정 릴리스
DATABASE_URL=... npm run corpus:import:batch -- --release-dir data/corpus/downloads/<tag> --apply
# 다운로드한 전체
DATABASE_URL=... npm run corpus:import:batch -- --all --apply
```

`scripts/import-corpus-batch-shadow.mjs`가 v2 레코드를 `corpus_releases/lexemes/
senses/glosses/examples`에 `shadow`로 적재한다. canary 전용 audit를 우회하되 필수
불변식(schemaVersion 2.0.0, research-only, 체크섬)만 검사하고 `prepareShadowRows`를
재사용한다. idempotent(체크섬 기반, 중복은 skip). 실측: 68개 배치 →
**corpus_lexemes 68,427 / corpus_senses 90,955 / de→ko gloss 있는 sense 90,955**.
개인 `vocabulary_items`는 이 과정에서 **전혀 늘지 않는다**(참조일 뿐).

### 2.3 wordfreq 우선 노출 + 학습분만 기록

코퍼스는 빈도 내림차순으로 빌드돼 있다(batch-0001 = 최빈도, 파일 내 순서 = 빈도순).
`CorpusExposureSource`(`src/corpus/corpus-exposure-source.ts`)는 명시적으로
`active`인 릴리스만 대상으로 `release_key`의 `batch-NNNN` 번호와 lexeme
순서로 **wordfreq ASC** 정렬해, 설명어 gloss가 있고
아직 학습하지 않은(vocabulary에 `corpus_sense_id`가 없는) sense를 상위 N개 반환한다.

`CORPUS_AUTO_ADD_ENABLED=true`이면 `plan:once`(daily planner)가 하루 목표 부족분만큼
상위 wordfreq 단어를 `CorpusStudySeeder`로 `vocabulary_items`에 기록한다
(`source_type=corpus`, `corpus_sense_id/selected_gloss_id`, `article`). 즉 **노출 대상이
되는 순간에만** 개인 단어장에 들어가고(=학습분 기록), 나머지 수만 개는 참조로 남는다.
실측 top: `das Wochenende`, `Google`, `ehrlich`, `die Kultur`, `vergessen`(batch-0001
고빈도어, 관사 포함). 발송 카드는 `article`을 접두해 `das Wochenende`처럼 표시한다.

## 3. 예문·관사(article) 단어장 저장

`vocabulary_items`에 nullable `article`/`example_text`/`example_language` 컬럼을
additive 마이그레이션(`20260929140000_vocabulary_article_example`)으로 추가했다. 성별이
없는 언어는 자연히 null이다. **gender는 추론하지 않는다** — 관사 원문(der/die/das/le/la…)을
그대로 저장·표시한다.

- 코퍼스 단어: 적재 시 sense.attributes.german.article을 읽어 `article`에 저장.
- 유저 `/add`: 확장 문법(하위호환)
  - `/add der Apfel - 사과` → article "der", term "Apfel"
  - `/add Apfel - 사과 | Der Apfel ist rot.` → 예문
- 발송 카드(`formatExposureMessage`)는 article을 접두하고 예문을 별도 줄로 렌더한다.

## 4. 언어 선택 (/language switch)

`/language switch <target> <explanation>`로 학습 언어를 선택한다(다음 로컬 날짜에 적용).
초기에는 switch 시 코퍼스를 개인 단어장에 즉시 복사하는 방식을 시도했으나, 이는 참조
코퍼스 설계와 어긋나므로 **폐기**했다. 현재는 §2.3의 **plan 시 wordfreq 상위 단어를
학습분으로 기록**하는 방식으로 대체됐다(switch는 언어만 바꾸고, 노출 대상이 되는 순간
기록). 관련 env는 `CORPUS_AUTO_ADD_ENABLED`(기본 off)이며, 켜지면 daily planner가
부족분을 코퍼스에서 top-up한다.

## 발송 테스트 (plan → send → exposure, 참조 코퍼스 경로)

2026-09-29 실제 발송으로 참조 코퍼스 파이프라인을 검증했다.

- de→ko 활성 프로필 + `CORPUS_AUTO_ADD_ENABLED=true` 상태에서 `plan:once` 실행 →
  `CorpusStudySeeder`가 wordfreq 상위 단어를 `vocabulary_items`에 기록
  (`source_type=corpus`, `article` das/die 포함) → 8개 항목 배치 생성
  (`Wochenende`, `Google`, `ehrlich`, `Kultur`, `vergessen` …).
- 예약 시각 경과 후 `send:once` → `sentCount: 1`, `status: "sent"`,
  Telegram `message_id: 83`, `failed: 0`, `unrecorded: 0`.
- `exposure:once` 후 DB: 배치 `status=sent`, `sent_at` 기록, `exposure_events` 8건 sent.
- 테스트 종료 후 발송 창/핑/목표 설정을 원래 값(09:00–21:00, pings 2, interval 90,
  target 10)으로 복원했다. 60k 참조 코퍼스는 그대로, 개인 단어장에는 학습분만 남았다.

주의: 자동 발송 배치/타이머는 여전히 설치되어 있지 않다(파일럿 타이머는 disabled).
위 발송은 수동 1회 실행이며, 주기 스케줄링 재개는 별도의 날짜 결정이 필요하다.
