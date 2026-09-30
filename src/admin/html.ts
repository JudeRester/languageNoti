/**
 * Server-side HTML rendering helpers. All dynamic values MUST be passed through
 * {@link escapeHtml} before interpolation. No client framework, no external
 * assets — the admin pages are self-contained strings served under a strict CSP.
 */

/** Escapes a value for safe interpolation into HTML text or attribute context. */
export function escapeHtml(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const PAGE_STYLE = `
  :root { color-scheme: light dark; }
  body { font-family: system-ui, sans-serif; margin: 0; padding: 2rem; line-height: 1.5; }
  main { max-width: 60rem; margin: 0 auto; }
  h1 { font-size: 1.4rem; }
  h2 { font-size: 1.1rem; margin-top: 2rem; }
  nav a { margin-right: 1rem; }
  table { border-collapse: collapse; width: 100%; margin: 0.5rem 0 1.5rem; }
  th, td { border: 1px solid #8884; padding: 0.4rem 0.6rem; text-align: left; font-size: 0.9rem; }
  th { background: #8882; }
  form { margin: 1rem 0; padding: 1rem; border: 1px solid #8884; border-radius: 0.4rem; }
  label { display: block; margin: 0.4rem 0; }
  input[type=text] { width: 20rem; max-width: 100%; padding: 0.3rem; }
  button { padding: 0.4rem 0.9rem; cursor: pointer; }
  .warn { background: #f9c34433; border: 1px solid #f9c344; padding: 0.8rem; border-radius: 0.4rem; }
  .danger { background: #e5484d22; border: 1px solid #e5484d; padding: 0.8rem; border-radius: 0.4rem; }
  .muted { color: #8886; }
  .pill { display: inline-block; padding: 0.1rem 0.5rem; border: 1px solid #8886; border-radius: 1rem; font-size: 0.8rem; }
  tr.refused td { background: #e5484d1f; }
  .pill.refused { border-color: #e5484d; color: #e5484d; }
  .pill.allowed-outcome { border-color: #30a46c; color: #30a46c; }
`;

/** Wraps page body content in a full HTML document with the shared inline style. */
export function renderPage(title: string, body: string): string {
  const safeTitle = escapeHtml(title);
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safeTitle}</title>
<style>${PAGE_STYLE}</style>
</head>
<body><main><h1>${safeTitle}</h1>
<nav><a href="/">Allowlist</a><a href="/accounts">Accounts</a><a href="/monitoring">Monitoring</a><a href="/logs">Logs</a><a href="/logout">Logout</a></nav>
${body}
</main></body>
</html>`;
}

/** Renders the unauthenticated login page. */
export function renderLoginPage(error?: string): string {
  const errorBlock = error ? `<p class="danger">${escapeHtml(error)}</p>` : "";
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Admin Login</title>
<style>${PAGE_STYLE}</style>
</head>
<body><main><h1>Admin Login</h1>
${errorBlock}
<form method="POST" action="/login">
<label>Username<br><input type="text" name="username" autocomplete="username" autofocus></label>
<label>Password<br><input type="password" name="password" autocomplete="current-password"></label>
<button type="submit">Sign in</button>
</form>
<p class="muted">Break-glass: if no account exists yet, or you are locked out, sign in with the admin break-glass token as the password (leave the username blank). Create an account afterward so the token can be retired.</p>
<p class="muted">This page may be reachable on the LAN. Do not expose it publicly without TLS or an SSH tunnel.</p>
</main></body>
</html>`;
}

/** One aggregated sender row plus whether it is already on the effective allowlist. */
export type RecentSenderView = {
  telegramUserId: string;
  username: string | null;
  firstName: string | null;
  lastCommand: string;
  lastOutcome: "allowed" | "refused";
  attemptCount: number;
  lastOccurredAt: Date;
  alreadyAllowed: boolean;
};

/**
 * Renders the "recent Telegram senders" section of the allowlist page. Every
 * dynamic value is escaped. The one-click add button posts to the EXISTING
 * `/allowlist/add` mutation with the shared per-session CSRF token, so there is
 * no second write path. Refused attempts get a `refused` row class so an
 * unexpected stranger stands out.
 */
export function renderRecentSenders(senders: RecentSenderView[], csrfToken: string): string {
  const intro = `<h2>Recent Telegram senders</h2>
<p class="muted">Aggregated recent attempts against the bot. Only the command word is stored, never its arguments. Most recent first.</p>`;

  if (senders.length === 0) {
    return `${intro}
<p class="muted">No senders recorded yet. Attempts appear here once someone messages the bot — then you can allow their Telegram user ID in one click.</p>`;
  }

  const rows = senders
    .map((s) => {
      const rowClass = s.lastOutcome === "refused" ? ' class="refused"' : "";
      const outcomePill =
        s.lastOutcome === "refused"
          ? `<span class="pill refused">refused</span>`
          : `<span class="pill allowed-outcome">allowed</span>`;
      const identity = `${escapeHtml(s.username ? `@${s.username}` : "—")}${
        s.firstName ? ` <span class="muted">(${escapeHtml(s.firstName)})</span>` : ""
      }`;
      const action = s.alreadyAllowed
        ? `<span class="pill">already allowed</span>`
        : `<form method="POST" action="/allowlist/add" style="border:none;padding:0;margin:0">
<input type="hidden" name="csrf" value="${escapeHtml(csrfToken)}">
<input type="hidden" name="telegramUserId" value="${escapeHtml(s.telegramUserId)}">
<input type="hidden" name="note" value="added from recent senders">
<button type="submit">Allow this ID</button></form>`;
      return `<tr${rowClass}>
<td>${escapeHtml(s.telegramUserId)}</td>
<td>${identity}</td>
<td>${escapeHtml(s.lastCommand)}</td>
<td>${outcomePill}</td>
<td>${escapeHtml(s.attemptCount)}</td>
<td>${escapeHtml(s.lastOccurredAt.toISOString())}</td>
<td>${action}</td>
</tr>`;
    })
    .join("\n");

  return `${intro}
<table>
<thead><tr><th>Telegram ID</th><th>Username / name</th><th>Last command</th><th>Last outcome</th><th>Attempts</th><th>Last seen</th><th>Action</th></tr></thead>
<tbody>
${rows}
</tbody>
</table>`;
}
