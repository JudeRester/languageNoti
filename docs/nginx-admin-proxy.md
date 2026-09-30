Status: draft — nginx 리버스 프록시 + TLS 구성 및 런북. 실 배포 전 대상 호스트에서 `nginx -t`와 아래 검증 체크리스트를 반드시 통과시킬 것.

# nginx 리버스 프록시로 관리자 페이지를 TLS 뒤에 두기

이 문서는 관리자 페이지(`src/admin/server.ts`)를 **별도 호스트의 nginx 뒤에 두고 TLS로 종단**하는 방법을 다룬다. 관리자 페이지 자체의 보안 모델은 [관리자 웹 페이지](./admin-page.md)를 따르며, 이 문서는 그 문서를 **대체하지 않고 보완**한다. 특히 [admin-page.md의 "외부 접근"](./admin-page.md) 절에서 언급한 "리버스 프록시를 쓴다면 프록시에서 제한한다"는 원칙을 구체화한 것이다.

관련 파일: `deploy/nginx/language-noti-admin.conf` (실제 nginx 사이트 설정).

## 토폴로지

```text
                      HTTPS (TLS 1.2/1.3)              HTTP (평문, 사설망 내부)
   [관리자 브라우저]  ───────────────────▶  [nginx 호스트]  ───────────────────▶  [앱 호스트]
   192.168.0.0/24                          192.168.0.38                          192.168.0.40:8787
   (LAN 클라이언트)                         :443 / :80(리다이렉트)                 admin 앱
```

- 앱 호스트: `192.168.0.40`, 관리자 앱이 `8787` 포트에서 대기.
- nginx 호스트: `192.168.0.38` (별도 장비). `443`에서 TLS 종단, `80`은 HTTPS로 리다이렉트.
- LAN: `192.168.0.0/24`.

nginx와 앱 호스트 사이 구간은 사설망 내부의 평문 HTTP다. 앱은 TLS를 직접 하지 못하므로, 외부 노출 구간(브라우저↔nginx)의 암호화를 nginx가 책임진다.

## 왜 이 구성이 필요한가

관리자 페이지는 봇 접근 권한을 부여할 수 있는 **특권 화면**이다. 앱은 자체적으로 다음을 이미 한다(코드 확인 결과):

- 세션 쿠키에 `HttpOnly; SameSite=Strict; Path=/` 설정.
- 응답마다 보안 헤더 4종 부착: `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; form-action 'self'`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`.
- CSRF 토큰 + `Origin`/`Host` 일치 검사.
- 소켓의 **실제 주소**(`req.socket.remoteAddress`)만으로 IP 게이트를 수행.

하지만 앱은 **평문 HTTP만** 말한다. TLS가 없으면 `ADMIN_TOKEN`과 세션 쿠키가 평문으로 흐르고, 같은 LAN의 다른 장비가 이를 도청할 수 있다(admin-page.md의 "남는 위험" 참조). nginx가 TLS를 종단하면 이 문제를 해결한다.

## ⚠️ 가장 중요한 아키텍처 포인트 — bypass 위험

앱의 IP 게이트(`src/admin/ip-access.ts`)는 **소켓의 실제 주소만** 검사하며 `X-Forwarded-For` 같은 전달 헤더를 **의도적으로 신뢰하지 않는다**(코드 주석에 명시). nginx가 앞단에 붙으면:

- 앱 입장에서 **모든 요청은 nginx(`192.168.0.38`)에서 오는 것**으로 보인다. 앱은 이제 클라이언트를 구분할 수 없다.
- 따라서 **개별 클라이언트 IP 제한은 반드시 nginx로 옮긴다**(`allow`/`deny`). 앱 레벨의 CIDR로는 더 이상 클라이언트를 구분할 수 없다.

그리고 결정적으로:

> 앱 호스트의 `ADMIN_ALLOWED_CIDRS`를 `192.168.0.0/24` 그대로 두면, **LAN의 아무 장비나 `http://192.168.0.40:8787`로 nginx를 우회**해 TLS·레이트리밋·클라이언트 allowlist를 전부 건너뛰고 직접 접속할 수 있다.

이를 막으려면 cutover 후 앱 호스트에서:

```bash
export ADMIN_BIND_HOST=0.0.0.0
export ADMIN_ALLOWED_CIDRS="192.168.0.38/32,loopback"
```

- `192.168.0.38/32` — nginx 호스트만 허용.
- `loopback` — 앱 호스트 자신에서의 점검(`curl 127.0.0.1:8787`)용. **loopback을 빼면 로컬 점검이 403이 된다**(admin-page.md 실측 확인).
- 결과: 앱은 오직 nginx(와 자기 자신)만 받아들이고, 실제 클라이언트 필터링은 nginx가 한다.

가능하면 여기에 더해 **방화벽으로 `8787`을 `192.168.0.38`에만 개방**한다(아래 참조). 방화벽 + 앱 CIDR 제한은 서로 보완하는 이중 방어다. 방화벽을 쓸 수 없는 환경이라면 앱 레벨 `ADMIN_ALLOWED_CIDRS` 제한이 **이식 가능한 최소 방어(fallback)**다.

## 배포 순서 (ordered)

### 0. 사전 확인 (앱 호스트, `192.168.0.40`)

관리자 앱이 `8787`에서 이미 동작 중인지 확인한다. 앱 실행/토큰 설정은 [admin-page.md](./admin-page.md)를 따른다.

### 1. 인증서 생성 (nginx 호스트, `192.168.0.38`)

사설 IP에는 **Let's Encrypt를 사용할 수 없다**(공인 DNS/도달성 검증 불가). LAN에서는 **자체 서명 인증서**가 올바른 선택이다.

```bash
sudo mkdir -p /etc/nginx/tls

# IP를 SAN에 넣어 자체 서명 인증서 생성 (10년, RSA 2048).
# hostname을 쓰려면 DNS:admin.lan 을 SAN에 추가하고 클라이언트가 그 이름으로 접속.
sudo openssl req -x509 -newkey rsa:2048 -nodes \
  -keyout /etc/nginx/tls/language-noti-admin.key \
  -out    /etc/nginx/tls/language-noti-admin.crt \
  -days 3650 \
  -subj "/CN=192.168.0.38" \
  -addext "subjectAltName=IP:192.168.0.38,DNS:admin.lan"

sudo chmod 600 /etc/nginx/tls/language-noti-admin.key
sudo chown root:root /etc/nginx/tls/language-noti-admin.key
```

- `-addext "subjectAltName=..."` — 최신 브라우저는 CN이 아니라 **SAN**을 본다. IP로 접속하려면 `IP:` 항목이 반드시 필요하다.
- 브라우저는 자체 서명 인증서에 대해 **처음 한 번 경고**한다(신뢰 저장소에 없기 때문). 조직 CA로 서명하거나 클라이언트에 이 `.crt`를 신뢰 인증서로 설치하면 경고를 없앨 수 있다.

### 2. nginx 설치 및 사이트 배치 (nginx 호스트)

```bash
# Debian/Ubuntu
sudo apt-get update && sudo apt-get install -y nginx

# 이 저장소의 사이트 설정을 conf.d 로 복사 (limit_req_zone 이 http{} 스코프에 있어야 하므로
# server 블록만 두는 sites-available 이 아니라 conf.d 사용을 권장)
sudo cp deploy/nginx/language-noti-admin.conf /etc/nginx/conf.d/language-noti-admin.conf

# 문법 검증 (필수)
sudo nginx -t

# 활성화 및 리로드
sudo systemctl enable --now nginx
sudo systemctl reload nginx
```

> 배포 전 `nginx -t`가 통과해야 한다. 본 저장소 작업 환경에는 nginx가 설치되어 있지 않아 여기서는 문법 검증을 실행하지 못했다. 대상 호스트에서 반드시 실행할 것.

> **HTTP/2 문법은 nginx 버전에 따라 다르다.** 먼저 `nginx -v`로 버전을 확인한다.
> - **1.25.1 미만** (Ubuntu 22.04 = 1.18, Ubuntu 24.04 = 1.24): 설정 파일에 기본으로
>   들어 있는 `listen 443 ssl http2;` 형태를 그대로 쓴다.
> - **1.25.1 이상**: `listen ... http2` 파라미터가 deprecated다. 해당 두 줄을 주석 처리하고
>   설정 파일에 주석으로 준비된 `listen 443 ssl;` + `http2 on;` 형태로 바꾼다.
>
> 버전이 1.24 이하인데 `http2 on;`을 쓰면 `nginx -t`가
> `unknown directive "http2"`로 실패한다.

### 3. 앱 호스트 환경 변경 및 재기동 (앱 호스트, `192.168.0.40`)

위 "가장 중요한 포인트"의 값으로 변경한다.

```bash
export ADMIN_BIND_HOST=0.0.0.0
export ADMIN_ALLOWED_CIDRS="192.168.0.38/32,loopback"
# 관리자 앱을 재기동 (실행 방식은 admin-page.md 참조)
```

### 4. 방화벽 (앱 호스트, `192.168.0.40`) — 강력 권장

목표: `8787`을 `192.168.0.38`에서만 도달 가능하게 한다. 아래 중 **하나**를 선택.

#### 대안 A — ufw

```bash
sudo ufw allow from 192.168.0.38 to any port 8787 proto tcp
sudo ufw deny 8787/tcp          # 그 외 전부 차단
sudo ufw reload
sudo ufw status verbose
```

#### 대안 B — nftables

```bash
sudo nft add table inet filter 2>/dev/null || true
sudo nft add chain inet filter input '{ type filter hook input priority 0; }' 2>/dev/null || true
# nginx 호스트만 8787 허용
sudo nft add rule inet filter input ip saddr 192.168.0.38 tcp dport 8787 accept
# 나머지 8787 접근 거부
sudo nft add rule inet filter input tcp dport 8787 drop
sudo nft list ruleset | grep 8787
```

#### 대안 B' — iptables (nftables 대신 legacy 사용 시)

```bash
sudo iptables -A INPUT -p tcp -s 192.168.0.38 --dport 8787 -j ACCEPT
sudo iptables -A INPUT -p tcp --dport 8787 -j DROP
# 재부팅 후 유지하려면 iptables-persistent 등으로 저장할 것
sudo iptables -L INPUT -n --line-numbers | grep 8787
```

방화벽을 쓸 수 없으면 3단계의 `ADMIN_ALLOWED_CIDRS="192.168.0.38/32,loopback"`가 이식 가능한 fallback 방어다.

### 5. 클라이언트 IP 제한 좁히기 (선택, nginx 호스트)

기본 사이트 설정은 `allow 192.168.0.0/24; deny all;`이다. 단일 관리 워크스테이션만 허용하려면 `deploy/nginx/language-noti-admin.conf`의 해당 줄을 다음처럼 바꾸고 리로드한다.

```nginx
allow 192.168.0.55;   # 관리 워크스테이션
deny all;
```

```bash
sudo nginx -t && sudo systemctl reload nginx
```

## 검증 체크리스트

`ADMINHOST=192.168.0.38`, `APPHOST=192.168.0.40`로 둔다. 자체 서명이므로 `curl`에는 `-k`가 필요하다.

### (a) HTTPS가 프록시를 통해 동작

```bash
curl -k -sSI "https://192.168.0.38/login"
# 기대: HTTP/2 200
# 응답 헤더에 앱이 보낸 Content-Security-Policy, X-Content-Type-Options: nosniff,
# Referrer-Policy: no-referrer, Cache-Control: no-store 와
# nginx가 추가한 Strict-Transport-Security: max-age=31536000, X-Frame-Options: DENY 가 함께 보여야 한다.
```

로그인까지 확인하려면 실제 브라우저에서 `https://192.168.0.38/`에 접속해 토큰으로 로그인한다(처음 한 번 인증서 경고).

### (b) cutover 후 앱 직접 접근이 거부됨 (nginx가 아닌 LAN 호스트에서)

`192.168.0.38`이 아닌 다른 LAN 장비(예: `192.168.0.55`)에서:

```bash
curl -sS -m 5 "http://192.168.0.40:8787/login" ; echo " <- exit=$?"
# 기대(방화벽 있음): 연결 자체가 막혀 timeout/refused (exit 7 또는 28)
# 기대(방화벽 없이 앱 CIDR 제한만): TCP 는 붙지만 앱이 403 Forbidden 반환
#   -> 본문 "Forbidden", 앱 로그에 "refused connection from 192.168.0.55" 기록
```

앱 호스트 자신에서의 로컬 점검은 여전히 되어야 한다(loopback 허용):

```bash
# 앱 호스트(192.168.0.40)에서
curl -sSI "http://127.0.0.1:8787/login"   # 기대: 200
```

### (c) HTTP → HTTPS 리다이렉트

```bash
curl -sSI "http://192.168.0.38/login"
# 기대: HTTP/1.1 301 Moved Permanently
#       Location: https://192.168.0.38/login
```

### (d) /login 레이트리밋

```bash
for i in $(seq 1 20); do \
  curl -k -s -o /dev/null -w "%{http_code}\n" -X POST "https://192.168.0.38/login" ; \
done
# 기대: 앞쪽 몇 건은 200/401(정상 처리), burst 초과분부터 429 가 섞여 나온다.
#       (설정: rate=5r/m, burst=5, limit_req_status 429. 기본 limit_req 상태는 503.)
```

## 롤백 절차

1. nginx 사이트 비활성화:
   ```bash
   sudo rm /etc/nginx/conf.d/language-noti-admin.conf
   sudo nginx -t && sudo systemctl reload nginx
   ```
2. 앱 호스트 환경을 이전 값으로 되돌린다(원래 운용 방식에 맞게). 예를 들어 LAN 직접 접근을 다시 허용하려면:
   ```bash
   export ADMIN_ALLOWED_CIDRS="192.168.0.0/24,loopback"
   # 관리자 앱 재기동
   ```
   또는 admin-page.md의 권장대로 loopback 바인딩 + SSH 터널로 되돌린다:
   ```bash
   export ADMIN_BIND_HOST=127.0.0.1   # ADMIN_ALLOWED_CIDRS 불필요
   ```
3. 방화벽 규칙 원복:
   ```bash
   # ufw
   sudo ufw delete allow from 192.168.0.38 to any port 8787 proto tcp
   sudo ufw delete deny 8787/tcp
   # nftables/iptables 는 추가한 규칙을 handle/line 번호로 삭제
   ```

> 주의: `ADMIN_ALLOWED_CIDRS`를 넓히면 그만큼 우회 노출이 커진다. 롤백은 nginx를 걷어낸 뒤에만 하고, 넓힌 상태를 방치하지 말 것.

## 이 구성이 막는 것과 막지 못하는 것

막는 것:

- **평문 LAN 도청**: TLS 종단으로 브라우저↔nginx 구간이 암호화되어, 같은 LAN의 다른 장비가 `ADMIN_TOKEN`·세션 쿠키를 수동적으로 수집(passive sniffing)하는 것을 막는다. 평문 HTTP는 이걸 못 막는다.
- **인터넷/광범위 접근**: nginx의 `allow/deny`와 앱 CIDR 제한, 방화벽으로 접근 출처를 좁힌다.
- **로그인 무차별 대입**: `/login` 레이트리밋으로 토큰 추측 속도를 크게 낮춘다.
- **nginx 우회 직접 접속**: 앱 CIDR을 `192.168.0.38/32,loopback`로 좁히고(+방화벽) 우회 경로를 닫는다.

막지 못하는 것:

- **최초 접속 시 서버 신원 인증**: 자체 서명 인증서는 채널을 암호화할 뿐, 브라우저에 서버 신원을 증명하지 못한다. 처음 접속 시 경고가 뜨고, 사용자가 그 경고를 무시하고 지문을 확인하지 않으면 능동적 MITM에 취약할 수 있다. 이를 없애려면 조직 CA 서명 또는 클라이언트에 인증서 신뢰 설치가 필요하다.
- **토큰을 아는 사람의 오남용**: 허용된 네트워크 안에서 `ADMIN_TOKEN`을 아는 주체는 여전히 허용 목록을 조작할 수 있다. 토큰을 길게 유지하고 주기적으로 교체한다.
- **nginx↔앱 구간 암호화**: 이 구간은 사설망 평문이다. 이 구간까지 보호하려면 mTLS나 별도 터널이 필요하다(본 구성 범위 밖).
- **애플리케이션 로직 취약점**: nginx는 네트워크·전송 계층 방어이며 앱 자체의 CSRF/입력검증/세션 관리를 대체하지 않는다(그 부분은 앱이 담당하며 admin-page.md 참조).
