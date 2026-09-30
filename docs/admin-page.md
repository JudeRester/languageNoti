# 관리자 웹 페이지 (Admin Page)

로컬 전용 관리자 웹 페이지다. 세 가지 일을 한다.

1. **관리자 계정(admin accounts) 로그인** — username + password 계정으로 로그인하고, 계정을 추가/삭제·비밀번호 변경한다. 기존 `ADMIN_TOKEN`은 절대 잠기지 않도록 **break-glass** 경로로 남는다.
2. **Telegram 허용 사용자(allowlist) 관리** — DB 기반 허용 사용자 추가/삭제/조회
3. **서비스 모니터링** — DB 연결, 마이그레이션, 각종 카운트, 발송 위험 지표, 최근 배치, 봇 서비스 상태

이 페이지는 봇 접근 권한을 부여할 수 있는 **특권(privileged) 화면**이다. 따라서 기본적으로 localhost에만 바인딩되고, 강력한 토큰을 요구하며, 실패 시 닫히는(fail-closed) 방식으로 동작한다.

## 봇과 분리된 별도 프로세스

관리자 서버는 **봇과 완전히 분리된 독립 프로세스**다. 봇(`src/main.ts`)이 이 서버를 시작하지 않으며, 이 서버는 봇 기동에 아무 영향도 주지 않는다. 명시적으로만 실행한다.

```bash
npm run admin:serve
```

진입점은 `src/admin/main.ts`이고, HTTP 서버 구현은 `src/admin/server.ts`다. 런타임 의존성은 Node 표준 모듈(`node:http`, `node:crypto`, `node:url`)과 기존 Prisma 클라이언트뿐이며, **새로운 npm 의존성은 추가하지 않는다.** 클라이언트 프레임워크, 외부 CSS/JS/CDN도 사용하지 않고 HTML을 문자열로 서버 렌더링한다.

## 필수/선택 환경 변수

| 변수 | 필수 | 기본값 | 검증 |
| --- | --- | --- | --- |
| `ADMIN_TOKEN` | **필수** | 없음(기본값 없음) | 비어 있거나 32자 미만이면 서버가 기동을 거부한다. break-glass 로그인 경로로도 쓰인다 |
| `ADMIN_BIND_HOST` | 선택 | `127.0.0.1` | loopback이 아니면 경고 로그를 남긴다 |
| `ADMIN_PORT` | 선택 | `8787` | 1–65535 정수만 허용 |
| `ADMIN_USERNAME` | 선택 | 없음 | `admin:user:create` 부트스트랩 CLI에서만 읽는다(서버 기동에는 무관) |
| `ADMIN_PASSWORD` | 선택 | 없음 | `admin:user:create`에서만 읽는다. 12자 이상, 출력되지 않음 |

- `ADMIN_TOKEN`은 **절대 기본값을 두지 않는다.** 없거나 빈 문자열이거나 32자 미만이면 서버가 명확한 오류와 함께 기동을 거부한다(fail-closed). 예: `openssl rand -hex 32`로 생성한다.
- 실제 토큰을 추적되는(tracked) 파일에 절대 커밋하지 않는다.

`.env.example`에 위 변수들이 주석과 함께 추가되어 있다.

## 시작 방법

```bash
# 강력한 토큰을 임시로 지정하고 실행 (추적되는 파일에 토큰을 쓰지 말 것)
ADMIN_TOKEN="$(openssl rand -hex 32)" npm run admin:serve
```

기동 후 브라우저에서 `http://127.0.0.1:8787/` 에 접속하면 로그인 폼이 나온다. 토큰을 입력해 로그인한다.

## 보안 모델

- **localhost 바인딩:** 기본 바인드 호스트는 `127.0.0.1`이다. `ADMIN_BIND_HOST`로 바꿀 수 있으나, loopback 주소가 아니면 "localhost 밖에서 접근 가능하다"는 눈에 띄는 경고를 로그로 남긴다.
- **32자 이상 토큰 필수 / fail-closed:** 토큰이 없거나 짧으면 서버가 시작되지 않는다.
- **타이밍 세이프 비교:** 제출된 토큰과 `ADMIN_TOKEN`을 비교할 때, 양쪽을 먼저 SHA-256으로 고정 길이(32바이트)로 해시한 뒤 `crypto.timingSafeEqual`로 비교한다. 이렇게 하면 길이 차이가 타이밍으로 새지 않고, `timingSafeEqual`의 동일 길이 요구 때문에 예외가 발생하지도 않는다.
- **세션 쿠키:** 로그인 성공 시 `HttpOnly`, `SameSite=Strict`, `Path=/` 세션 쿠키를 설정한다. 세션은 서버 메모리에만 저장된다.
- **인증 게이트:** 로그인 라우트를 제외한 모든 라우트는 인증되지 않은 요청을 401로 거부하며, **어떤 DB 작업도 수행하지 않는다.**
- **CSRF 방어:** 변경(추가/삭제) 라우트는 POST 전용이며, GET은 405로 거부한다. 각 세션마다 발급된 CSRF 토큰을 폼에 숨겨 넣고 서버에서 타이밍 세이프하게 검증한다. `Origin`/`Host` 헤더가 있으면 일치하지 않는 요청도 거부한다.
- **입력 검증:** Telegram 사용자 ID는 `^\d{1,32}$` 정규식을 통과해야 한다. 노트(note)는 길이 제한(255자)이 있고 출력 시 HTML 이스케이프한다. 페이지에 삽입되는 **모든 값은 HTML 이스케이프**되어 주입을 방지한다.
- **비밀 값 미노출:** `DATABASE_URL`, `TELEGRAM_BOT_TOKEN`, `ADMIN_TOKEN`, 그리고 **비밀번호 해시**는 렌더링하거나 로그로 남기지 않는다. 계정 목록은 해시 없는 안전한 projection만 반환한다.
- **비밀번호 해싱:** 계정 비밀번호는 `node:crypto`의 `scrypt`만 사용해 해싱한다(외부 의존성 없음). 사용자마다 무작위 16바이트 salt를 쓰고, 비용 파라미터(N=16384, r=8, p=1, 64바이트 키)를 함께 담은 자기서술 문자열 `scrypt$16384$8$1$<saltHex>$<hashHex>`로 저장한다. 검증은 동일 길이 버퍼에 대한 `crypto.timingSafeEqual`로 수행하며 평문은 저장·로그하지 않는다. 최소 길이는 12자다.
- **로그인 실패 타이밍 균일화:** 존재하지 않는 username에 대해서도 고정 decoy 해시로 scrypt 검증을 수행해, 응답 타이밍으로 계정 존재 여부가 새지 않는다. 실패 응답은 항상 `Invalid username or password.`라는 **일반화된 401**이며 'no such user'와 'wrong password'를 구분하지 않는다.
- **로그인 rate limiting:** 페이지가 LAN에서 접근 가능할 수 있으므로, source IP별 실패 횟수를 메모리에 추적해 **15분 내 10회 실패 후** 추가 시도를 HTTP 429로 거부한다. 로그인에 성공하면 해당 IP의 카운터가 초기화된다. 시계(clock)는 테스트를 위해 주입 가능하다.
- **보안 헤더:** 응답에 `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; form-action 'self'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`를 붙인다.

## 관리자 계정(admin accounts)

로그인은 이제 username + password **계정**으로 한다. `ADMIN_TOKEN`은 절대 잠기지 않도록 **break-glass** 경로로 남는다.

- **로그인:** `/login`에 `username` + `password`를 POST한다. 성공하면 오늘과 동일한 세션 쿠키(`HttpOnly; SameSite=Strict; Path=/`)와 CSRF 토큰이 발급되고 `lastLoginAt`가 기록된다.
- **break-glass:** password 필드에 `ADMIN_TOKEN` 값을 넣으면(username은 비워도 됨) 계정이 하나도 없어도 로그인된다. 이는 **잠김 방지(no lockout)** 보장이다. 로그인 폼과 계정 페이지에 break-glass로 명확히 라벨링된다. 첫 계정을 만든 뒤에는 토큰을 사실상 퇴역시키는 것을 권한다.
- **`/accounts` 페이지(인증 필요, POST는 CSRF 보호):** 계정 목록(username, 생성 시각, 마지막 로그인 — **해시는 절대 표시하지 않음**), 계정 생성, 비밀번호 변경, 계정 삭제. **마지막 남은 계정 삭제는 거부**한다.

### 첫 계정 부트스트랩 CLI

대화형 프롬프트 없이 ARGV 또는 환경 변수로 username/password를 읽고, 비밀번호를 **절대 출력하지 않는다.** 비밀번호는 12자 이상이어야 한다. 기존 username이면 비밀번호를 갱신한다.

```bash
# 환경 변수로
ADMIN_USERNAME=admin ADMIN_PASSWORD='a-strong-passphrase' npm run admin:user:create

# 또는 CLI 인자로
npm run admin:user:create -- --username admin --password 'a-strong-passphrase'
```

실제 비밀번호를 추적되는(tracked) 파일에 절대 쓰지 말 것. 셸에서만 export한다.

## 유효 허용 목록(union) 과 env break-glass ID

실제로 적용되는 허용 목록은 **두 출처의 합집합(union)** 이다.

1. 환경 변수 `ALLOWED_TELEGRAM_USER_IDS`로 제공되는 **break-glass ID** — 이 페이지에서 **추가/삭제 불가**하며 항상 허용된다. 변경하려면 환경 변수를 바꿔야 한다. 관리자 페이지에는 읽기 전용으로 명확히 라벨링되어 표시된다.
2. DB 기반 허용 사용자 — 이 페이지에서 추가/삭제한다.

허용 목록 관리 페이지는 DB 기반 사용자 목록(ID, 노트, 생성 시각)과 env break-glass ID를 함께 보여주고, 유효 허용 목록 크기를 표시한다. **유효 허용 목록이 비어 있으면**, 봇이 **아무 Telegram 사용자나 허용**한다는 경고를 눈에 띄게 표시한다.

## 최근 Telegram 발송자 (recent senders)와 원클릭 허용

운영자의 실제 흐름은 "누가 내 봇에 메시지를 보냈다 → 그 사람의 Telegram 사용자 ID를 확인한다 → 허용한다"이다. 이 흐름을 한 화면(`GET /`, 허용 목록 페이지)에서 끝낼 수 있도록 **최근 Telegram 발송자** 섹션을 둔다.

- 최근 시도를 **발송자별로 집계**해 최신순으로 보여준다(기본 상한 **20명**). 각 행은 Telegram 사용자 ID, 알려진 경우 username과 이름, 마지막 명령, 마지막 결과(allowed/refused), 시도 횟수, 마지막 시각을 표시한다.
- **아직 유효 허용 목록에 없는 발송자**에게는 해당 ID를 한 번에 추가하는 POST 폼 버튼("Allow this ID")을 렌더한다. 이 버튼은 **기존 `/allowlist/add` 변경 경로와 동일한 세션 CSRF 토큰**을 그대로 사용한다. 두 번째 쓰기 경로를 새로 만들지 않으며, 따라서 CSRF 보호가 동일하게 적용된다.
- **이미 허용된 발송자**에게는 버튼 대신 "already allowed" 상태 표시가 나온다.
- **거부(refused)된 시도는 행 배경과 결과 pill로 시각적으로 구분**해, 예상치 못한 낯선 사용자가 한눈에 드러나게 한다.
- 기록된 발송자가 아직 없으면, "봇에 누군가 메시지를 보내면 여기에 나타난다"는 안내(empty state)를 표시한다.

### 개인정보 보호와 보존 기간

- 저장되는 것은 **명령어(command word)뿐**이며, **그 인자(arguments)는 절대 저장하지 않는다.** 예: `/add apple - 사과`는 `/add`만 저장되고, 명령이 아닌 일반 메시지는 텍스트 대신 리터럴 `(message)`로 기록된다(`NON_COMMAND_LABEL`).
- 감사(audit) 행은 **30일**이 지나면 삭제된다(`COMMAND_ATTEMPT_RETENTION_MS = 30 * 24 * 60 * 60 * 1000`). 정리(prune)는 기록 경로 안에서, 매 기록마다가 아니라 500회 기록마다 또는 1시간 간격으로 수행되며 실패해도 봇 동작을 막지 않는다.

## 모니터링 페이지에서 보여주는 것

- 데이터베이스 연결 상태
- 마이그레이션 테이블 존재 여부, 적용된(applied)/미해결(unresolved) 마이그레이션 수 — preflight의 헬스체크 방식을 재사용한다
- 카운트: 사용자, 단어(vocabulary) 항목, 상태별 노출 배치(exposure batch), Review 세션, Review 답변
- 발송 위험 지표: `sending` 상태로 멈춘 배치 수, `attempt_count > 1`인 배치 수
- 최근 N개(기본 10개) 노출 배치의 상태와 타임스탬프
- 유효 허용 목록 크기
- 봇 서비스 상태 — `systemctl --user is-active language-noti-bot.service`를 best-effort로 조회한다. 실패하면 크래시하지 않고 `unknown`으로 표시하며, 사용자 입력이 셸 명령에 전달되지 않는다(고정 리터럴만 사용).

모니터링과 허용 목록 조회 쿼리는 모두 **읽기 전용**이다. 쓰기는 허용 목록 추가/삭제 두 가지뿐이다.

## 로그 페이지에서 보여주는 것

`/logs`에서 systemd journal의 최근 로그를 확인한다.

- 대상 유닛은 **고정 allowlist**에서만 고른다: `language-noti-bot.service`,
  `language-noti-scheduler.service`, `language-noti-pilot.service`. 요청 파라미터는 이 목록과 **비교만** 하며 명령에
  전달되지 않는다. 목록에 없는 값(예: `sshd.service`, `$(whoami)`, `; rm -rf /`)은
  조용히 봇 서비스로 대체된다.
- **사람이 읽을 수 있는 라벨과 한 줄 용도 설명**을 각 유닛에 붙여, 운영자가 어떤 유닛을 봐야 하는지 헷갈리지 않게 한다. 이는 표시(presentation) 전용이며 접근 결정에는 관여하지 않는다(`resolveUnit`은 그대로 고정 allowlist 비교만 수행한다).
  - `language-noti-bot.service` → "Telegram bot (live activity)": 명령·콜백에 응답하는 폴링 봇. **실시간 활동은 여기서** 본다.
  - `language-noti-scheduler.service` → "Exposure scheduler (live activity)": 사용자별 계획 생성과 도래 배치 발송 기록을 본다.
  - `language-noti-pilot.service` → "One-user pilot coordinator (historical)": 2026-08-27~09-02에 **경계가 종료된** 1인 파일럿 코디네이터. 타이머가 disabled/inactive이므로 이 화면은 보통 비어 있다. **historical**로 명확히 라벨링되어, 빈 화면을 오류로 오해하지 않게 한다.
- 이 저널 로그에는 **명령 단위 활동(누가 봇에 메시지를 보냈고 allowed/refused였는지)이 들어 있지 않다.** 로그 페이지에 그 사실을 알리는 안내와 함께 허용 목록 페이지의 "최근 Telegram 발송자" 섹션으로 안내하는 링크를 둔다.
- 줄 수는 10~500 사이로 clamp된다(기본 100). 숫자가 아니거나 범위를 벗어나면 기본값을 쓴다.
- `execFile`로 셸 없이 실행하므로 단어 분리(word splitting)가 일어나지 않는다.
- journal 읽기에 실패하면 크래시하지 않고 페이지에 오류 메시지로 표시한다.

### 로그 리댁션 (2중 방어)

표시 전에 시크릿을 제거한다.

1. **정확한 값**: 프로세스가 아는 `TELEGRAM_BOT_TOKEN`, `DATABASE_URL`,
   `PSQL_DATABASE_URL`, `ADMIN_TOKEN`을 문자열 치환으로 제거한다.
2. **형태 기반 패턴**: 값이 교체되었어도 잡기 위해 패턴으로 한 번 더 제거한다.
   - Telegram 봇 토큰 형태 `<숫자6+>:<토큰문자20+>` → `[REDACTED_TELEGRAM_TOKEN]`.
     grammY API 오류는 `https://api.telegram.org/bot<숫자>:<토큰>/sendMessage`처럼
     토큰이 `bot` 접두사에 붙어서 나오므로 이 경우까지 포함해 처리한다.
   - 접속 URL 내 자격증명 `scheme://user:password@host` → `scheme://[REDACTED]@`.

출력은 리댁션 후 HTML 이스케이프되어 `<pre>`로 렌더된다.

## 라우트

| 경로 | 메서드 | 인증 | 설명 |
| --- | --- | --- | --- |
| `/login` | GET | 불필요 | 로그인 폼(username + password) |
| `/login` | POST | 불필요 | 계정 또는 break-glass 토큰 검증 후 세션 쿠키 설정. 실패 시 일반화된 401, IP별 10회/15분 초과 시 429 |
| `/` | GET | 필요 | 허용 목록 관리 페이지 |
| `/allowlist/add` | POST | 필요 (+CSRF) | 허용 사용자 추가 |
| `/allowlist/remove` | POST | 필요 (+CSRF) | 허용 사용자 삭제 |
| `/accounts` | GET | 필요 | 관리자 계정 관리 페이지 |
| `/accounts/create` | POST | 필요 (+CSRF) | 계정 생성(비밀번호 12자 이상) |
| `/accounts/password` | POST | 필요 (+CSRF) | 비밀번호 변경(12자 이상) |
| `/accounts/delete` | POST | 필요 (+CSRF) | 계정 삭제(마지막 계정은 거부) |
| `/monitoring` | GET | 필요 | 모니터링 페이지 |
| `/logs` | GET | 필요 | 로그 페이지 (유닛·줄 수 선택) |
| `/logout` | GET | 필요 | 세션 종료 |

## 외부(같은 네트워크) 접근

기본값은 `127.0.0.1` 바인딩이므로 **같은 LAN의 다른 기기에서 `호스트IP:8787`로 접근하면
연결되지 않는다. 이는 의도된 동작이다.**

원격에서 봐야 한다면 아래 두 방법의 보안 차이를 이해하고 선택한다.

### 권장: SSH 터널 (바인딩을 loopback으로 유지)

서버 설정을 바꾸지 않고, 트래픽이 SSH로 암호화된다.

```bash
# 클라이언트에서 실행
ssh -N -L 8787:127.0.0.1:8787 <사용자>@<호스트IP>
# 그 후 클라이언트 브라우저에서 http://127.0.0.1:8787
```

### 대안: IP 대역 제한 + LAN 바인딩

`ADMIN_ALLOWED_CIDRS`로 접속 가능한 네트워크를 제한할 수 있다. 라우팅·인증·DB 작업보다
**먼저** 소켓의 실제 주소를 검사하며, 범위 밖이면 403을 반환하고 로그를 남긴다.

```bash
export ADMIN_BIND_HOST=0.0.0.0
export ADMIN_ALLOWED_CIDRS="192.168.0.0/24,loopback"
npm run admin:serve
```

- 형식: CIDR(`192.168.0.0/24`), 단일 IP(`192.168.0.55`, /32으로 취급), 키워드 `private`
  (10/8, 172.16/12, 192.168/16, 127/8, ::1), 키워드 `loopback`(127/8, ::1).
- **loopback을 빼먹지 말 것.** `192.168.0.0/24`만 지정하면 `127.0.0.1` 접속이 403으로
  막힌다(실측 확인).
- **non-loopback 바인딩 시 이 변수는 필수다.** 없으면 서버가 기동을 거부한다. 봇 접근
  권한을 줄 수 있는 표면을 의도 없이 노출하는 것을 막기 위한 fail-closed 규칙이다.
- 잘못된 값(`garbage`, `192.168.0.0/33` 등)은 조용히 통과시키지 않고 기동 거부한다.
- `X-Forwarded-For` 같은 전달 헤더는 **신뢰하지 않는다**. 리버스 프록시를 쓴다면 프록시에서
  제한한다.
- IPv4 CIDR은 정확히 매칭한다. Node가 IPv4 클라이언트를 `::ffff:192.168.0.40` 형태로
  보고하는 경우도 정규화해 처리한다. IPv6는 정확한 주소 일치만 지원하며 prefix 매칭은
  구현하지 않았다.

### IP 제한으로 무엇이 해결되고 무엇이 남는가

해결되는 것:

- 인터넷 전체에서의 접근과 스캐닝을 차단한다.
- 포트 포워딩·공인 IP로 인한 사고성 공개 노출을 막는다.

**남는 위험 (중요)**:

- **TLS가 없다.** `ADMIN_TOKEN`과 세션 쿠키가 평문으로 전송된다. 같은 LAN의 다른
  기기(공유 WiFi 단말, 감염된 IoT 기기 등)가 트래픽을 수집하면 토큰이 노출될 수 있다.
  IP 제한은 이 문제를 해결하지 못한다.
- 허용 대역 안에 있는 누구든 토큰만 알면 허용 목록에 자신을 추가할 수 있다.

따라서 IP 제한은 유용한 방어층이지만 SSH 터널과 동등하지 않다. 정리하면:

| 방법 | 인터넷 차단 | LAN 도청 방어 | 설정 변경 |
| --- | --- | --- | --- |
| SSH 터널 + loopback 바인딩 | 예 | **예 (암호화)** | 서버 변경 없음 |
| IP 대역 제한 + LAN 바인딩 | 예 | 아니오 (평문) | env 2개 |
| 제한 없이 LAN 바인딩 | 아니오 | 아니오 | 기동 거부됨 |

LAN 바인딩을 쓰려면 대역을 최대한 좁게(가능하면 단일 IP /32) 지정하고, `ADMIN_TOKEN`을
길게 유지·주기적으로 교체하며, 민감한 작업은 SSH 터널로 수행하는 것을 권한다.

## 경고: 공개 인터페이스에 노출하지 말 것

이 페이지는 봇 접근 권한을 부여할 수 있으므로, **추가 보호 장치 없이 공개(public) 인터페이스에 절대 노출하지 말 것.** 기본값은 `127.0.0.1` 바인딩이며, 원격 접근이 꼭 필요하다면 방화벽, 리버스 프록시, VPN, SSH 터널 등 별도의 보호 계층을 반드시 앞단에 두어야 한다. `ADMIN_BIND_HOST`를 loopback이 아닌 값으로 바꾸면 경고가 로그에 남는다.
