import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { URL } from "node:url";
import type { AdminUserRepository } from "./admin-user-repository.js";
import type { AllowlistRepository } from "./allowlist-repository.js";
import type { CommandAttemptRepository } from "./command-attempt-repository.js";
import { escapeHtml, renderLoginPage, renderPage, renderRecentSenders, type RecentSenderView } from "./html.js";
import { describeIpAllowlist, isAddressAllowed, normalizeAddress, type CidrRule } from "./ip-access.js";
import { LoginRateLimiter } from "./login-rate-limiter.js";
import type { LogService } from "./log-service.js";
import { describeUnit, READABLE_UNIT_LIST, resolveLineCount, resolveUnit } from "./log-service.js";
import type { MonitoringService } from "./monitoring-service.js";
import {
  assertPasswordStrength,
  DECOY_HASH,
  hashPassword,
  verifyPassword,
  WeakPasswordError,
} from "./password.js";

/**
 * The admin server is a self-contained node:http server. It is a privileged
 * surface — it can grant bot access — so it fails closed, binds to localhost by
 * default, requires a strong token, and defends every mutation with CSRF plus
 * Origin/Host checks. It never renders or logs secrets.
 */

const NOTE_MAX_LENGTH = 255;
const RECENT_SENDERS_LIMIT = 20;
const TELEGRAM_ID_PATTERN = /^\d{1,32}$/;
const USERNAME_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;
const GENERIC_LOGIN_FAILURE = "Invalid username or password.";
const SESSION_COOKIE = "admin_session";

export type AdminServerOptions = {
  adminToken: string;
  bindHost: string;
  port: number;
  allowlistRepository: AllowlistRepository;
  adminUserRepository: AdminUserRepository;
  monitoringService: MonitoringService;
  /** Optional audit source for the recent-senders section. Omitted -> section hidden/empty. */
  commandAttemptRepository?: CommandAttemptRepository;
  /** Optional journal reader for the log page. Omitted -> the page reports it is unavailable. */
  logService?: LogService;
  /** Env-provided break-glass IDs (read-only in the UI, cannot be deleted here). */
  envAllowedTelegramUserIds: string[];
  /** Whether the resolved bind host is a loopback address. */
  hostIsLoopback: boolean;
  /** Network-level allowlist checked before routing. Empty means no IP restriction. */
  allowedIpRules?: CidrRule[];
  /** Injectable for tests. Defaults to crypto.randomBytes-based IDs. */
  randomId?: () => string;
  /** Injectable login rate limiter. Defaults to 10 failures per 15 minutes per IP. */
  loginRateLimiter?: LoginRateLimiter;
  logger?: Pick<Console, "log" | "warn" | "error">;
};

type Session = {
  id: string;
  csrfToken: string;
};

const SECURITY_HEADERS: Record<string, string> = {
  "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cache-Control": "no-store",
};

/** Hashes an arbitrary-length input to a fixed 32-byte buffer for timing-safe compare. */
function fixedHash(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/**
 * Constant-time string comparison. Both sides are hashed to a fixed length
 * first, so differing input lengths neither leak via timing nor throw from
 * timingSafeEqual's equal-length requirement.
 */
export function timingSafeStringEqual(a: string, b: string): boolean {
  return timingSafeEqual(fixedHash(a), fixedHash(b));
}

export class AdminServer {
  private readonly options: AdminServerOptions;
  private readonly sessions = new Map<string, Session>();
  private readonly randomId: () => string;
  private readonly loginRateLimiter: LoginRateLimiter;
  private readonly logger: Pick<Console, "log" | "warn" | "error">;
  private server: Server | null = null;

  constructor(options: AdminServerOptions) {
    this.options = options;
    this.randomId = options.randomId ?? (() => randomBytes(32).toString("hex"));
    this.loginRateLimiter = options.loginRateLimiter ?? new LoginRateLimiter();
    this.logger = options.logger ?? console;
  }

  /** Exposed for tests: dispatch a request through the same handler node:http uses. */
  handler = (req: IncomingMessage, res: ServerResponse): void => {
    this.route(req, res).catch((error: unknown) => {
      const detail = error instanceof Error ? error.message : String(error);
      this.logger.error(`admin request failed: ${detail}`);
      if (!res.headersSent) {
        this.send(res, 500, "text/plain; charset=utf-8", "Internal Server Error");
      } else {
        res.end();
      }
    });
  };

  async listen(): Promise<{ host: string; port: number }> {
    if (!this.options.hostIsLoopback) {
      this.logger.warn(
        `WARNING: admin page bound to non-loopback host ${this.options.bindHost}. It is reachable beyond localhost; ensure a firewall or reverse proxy protects it.`,
      );
    }
    const server = createServer(this.handler);
    this.server = server;
    await new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(this.options.port, this.options.bindHost, () => {
        server.off("error", reject);
        resolve();
      });
    });
    const address = server.address();
    if (address && typeof address === "object") {
      return { host: address.address, port: address.port };
    }
    return { host: this.options.bindHost, port: this.options.port };
  }

  async close(): Promise<void> {
    const server = this.server;
    if (!server) {
      return;
    }
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    this.server = null;
  }

  private async route(req: IncomingMessage, res: ServerResponse): Promise<void> {
    // Network-level gate first: before routing, auth, or any database work.
    // Uses the raw socket address only; forwarded headers are not trusted.
    if (!isAddressAllowed(this.options.allowedIpRules ?? [], req.socket.remoteAddress)) {
      const peer = normalizeAddress(req.socket.remoteAddress ?? "unknown");
      this.logger.warn(`admin: refused connection from ${peer} (outside ADMIN_ALLOWED_CIDRS)`);
      this.send(res, 403, "text/plain; charset=utf-8", "Forbidden");
      return;
    }

    const url = new URL(req.url ?? "/", "http://localhost");
    const path = url.pathname;
    const method = req.method ?? "GET";

    // Login routes are the only unauthenticated surface.
    if (path === "/login") {
      if (method === "GET") {
        this.sendHtml(res, 200, renderLoginPage(), false);
        return;
      }
      if (method === "POST") {
        await this.handleLogin(req, res);
        return;
      }
      this.send(res, 405, "text/plain; charset=utf-8", "Method Not Allowed");
      return;
    }

    // All other routes require a valid session. Reject BEFORE any DB work.
    const session = this.sessionFromRequest(req);
    if (!session) {
      if (path === "/logout") {
        this.redirect(res, "/login");
        return;
      }
      this.sendHtml(res, 401, renderLoginPage("Authentication required."), false);
      return;
    }

    if (path === "/logout") {
      this.sessions.delete(session.id);
      this.clearCookie(res);
      this.redirect(res, "/login");
      return;
    }

    if (path === "/" && method === "GET") {
      await this.renderAllowlistPage(res, session);
      return;
    }
    if (path === "/allowlist/add" && method === "POST") {
      await this.handleMutation(req, res, session, "add");
      return;
    }
    if (path === "/allowlist/remove" && method === "POST") {
      await this.handleMutation(req, res, session, "remove");
      return;
    }
    if ((path === "/allowlist/add" || path === "/allowlist/remove") && method === "GET") {
      this.send(res, 405, "text/plain; charset=utf-8", "Method Not Allowed");
      return;
    }
    if (path === "/accounts" && method === "GET") {
      await this.renderAccountsPage(res, session);
      return;
    }
    if (path === "/accounts/create" && method === "POST") {
      await this.handleAccountCreate(req, res, session);
      return;
    }
    if (path === "/accounts/password" && method === "POST") {
      await this.handleAccountPassword(req, res, session);
      return;
    }
    if (path === "/accounts/delete" && method === "POST") {
      await this.handleAccountDelete(req, res, session);
      return;
    }
    if (
      (path === "/accounts/create" || path === "/accounts/password" || path === "/accounts/delete") &&
      method === "GET"
    ) {
      this.send(res, 405, "text/plain; charset=utf-8", "Method Not Allowed");
      return;
    }
    if (path === "/monitoring" && method === "GET") {
      await this.renderMonitoringPage(res);
      return;
    }
    if (path === "/logs" && method === "GET") {
      await this.renderLogsPage(res, url);
      return;
    }

    this.sendHtml(res, 404, renderPage("Not Found", "<p>Unknown page.</p>"), true);
  }

  private clientIp(req: IncomingMessage): string {
    // Uses the raw socket address only; forwarded headers are not trusted.
    return normalizeAddress(req.socket.remoteAddress ?? "unknown");
  }

  private startSession(res: ServerResponse): void {
    const session: Session = { id: this.randomId(), csrfToken: this.randomId() };
    this.sessions.set(session.id, session);
    res.setHeader(
      "Set-Cookie",
      `${SESSION_COOKIE}=${session.id}; HttpOnly; SameSite=Strict; Path=/`,
    );
    this.redirect(res, "/");
  }

  private async handleLogin(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const ip = this.clientIp(req);

    // Rate limit BEFORE any credential work so brute force is throttled per IP.
    if (this.loginRateLimiter.isBlocked(ip)) {
      this.sendHtml(res, 429, renderLoginPage("Too many attempts. Try again later."), false);
      return;
    }

    const body = await readBody(req);
    const params = new URLSearchParams(body);
    const username = (params.get("username") ?? "").trim();
    const password = params.get("password") ?? "";

    // Break-glass: a submitted value matching ADMIN_TOKEN logs in even when no
    // account exists, so the operator can never be locked out. Accepted from the
    // password field (username blank or otherwise).
    if (password.length > 0 && timingSafeStringEqual(password, this.options.adminToken)) {
      this.loginRateLimiter.clear(ip);
      this.startSession(res);
      return;
    }

    // Account login. On an unknown username, still perform a scrypt verification
    // against a fixed decoy hash so response timing does not reveal whether the
    // username exists.
    const account = username.length > 0 ? await this.options.adminUserRepository.findByUsername(username) : null;
    const storedHash = account?.passwordHash ?? DECOY_HASH;
    const passwordOk = verifyPassword(password, storedHash);

    if (account && passwordOk) {
      this.loginRateLimiter.clear(ip);
      await this.options.adminUserRepository.recordLogin(account.username, new Date());
      this.startSession(res);
      return;
    }

    // Generic failure: never distinguish 'no such user' from 'wrong password'.
    this.loginRateLimiter.recordFailure(ip);
    this.sendHtml(res, 401, renderLoginPage(GENERIC_LOGIN_FAILURE), false);
  }

  private async handleMutation(
    req: IncomingMessage,
    res: ServerResponse,
    session: Session,
    action: "add" | "remove",
  ): Promise<void> {
    const body = await readBody(req);
    const params = new URLSearchParams(body);

    // CSRF: per-session token must match. Reject before any DB work.
    const csrf = params.get("csrf") ?? "";
    if (!timingSafeStringEqual(csrf, session.csrfToken)) {
      this.sendHtml(res, 403, renderPage("Forbidden", "<p class=\"danger\">CSRF validation failed.</p>"), true);
      return;
    }

    // Origin/Host must match when present.
    if (!this.originAllowed(req)) {
      this.sendHtml(res, 403, renderPage("Forbidden", "<p class=\"danger\">Origin not allowed.</p>"), true);
      return;
    }

    const telegramUserId = (params.get("telegramUserId") ?? "").trim();
    if (!TELEGRAM_ID_PATTERN.test(telegramUserId)) {
      await this.renderAllowlistPage(res, session, "Telegram user ID must be 1–32 digits.");
      return;
    }

    if (action === "add") {
      const rawNote = params.get("note") ?? "";
      const note = rawNote.trim().slice(0, NOTE_MAX_LENGTH);
      await this.options.allowlistRepository.addAllowedUser(telegramUserId, note.length > 0 ? note : undefined);
    } else {
      await this.options.allowlistRepository.removeAllowedUser(telegramUserId);
    }
    this.redirect(res, "/");
  }

  private originAllowed(req: IncomingMessage): boolean {
    const host = req.headers.host;
    const origin = req.headers.origin;
    // A literal "null" is an OPAQUE origin — the browser is declining to reveal
    // the origin (e.g. under a strict Referrer-Policy over plain HTTP, or a
    // privacy-hardened context). It is not a real cross-site origin, so treat it
    // the same as an absent Origin header: the per-session CSRF token, checked
    // BEFORE this method, remains the actual defense. Without this, same-origin
    // form POSTs are wrongly refused with "Origin not allowed" because
    // `new URL("null")` throws.
    if (!origin || origin === "null") {
      return true;
    }
    if (origin && host) {
      try {
        const originHost = new URL(origin).host;
        return originHost === host;
      } catch {
        return false;
      }
    }
    // No Origin header (common for same-origin form POSTs) is acceptable; CSRF token still gates.
    return true;
  }

  /**
   * Build the recent-senders section. Marks senders already on the effective
   * allowlist so they show an "already allowed" state; everyone else gets a
   * one-click add form posting to the shared CSRF-protected `/allowlist/add`.
   * Repository failures degrade to an empty section rather than breaking the page.
   */
  private async renderRecentSendersBlock(session: Session, effectiveIds: Set<string>): Promise<string> {
    const repository = this.options.commandAttemptRepository;
    if (!repository) {
      return renderRecentSenders([], session.csrfToken);
    }
    let senders: RecentSenderView[];
    try {
      const records = await repository.listRecentSenders(RECENT_SENDERS_LIMIT);
      senders = records.map((r) => ({
        telegramUserId: r.telegramUserId,
        username: r.username,
        firstName: r.firstName,
        lastCommand: r.lastCommand,
        lastOutcome: r.lastOutcome,
        attemptCount: r.attemptCount,
        lastOccurredAt: r.lastOccurredAt,
        alreadyAllowed: effectiveIds.has(r.telegramUserId),
      }));
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      this.logger.error(`admin: failed to load recent senders: ${detail}`);
      senders = [];
    }
    return renderRecentSenders(senders, session.csrfToken);
  }

  private async renderAllowlistPage(res: ServerResponse, session: Session, error?: string): Promise<void> {
    const dbUsers = await this.options.allowlistRepository.listAllowedUsers();
    const envIds = this.options.envAllowedTelegramUserIds;
    const effectiveIds = new Set([...envIds, ...dbUsers.map((u) => u.telegramUserId)]);
    const effectiveSize = effectiveIds.size;

    const recentSendersBlock = await this.renderRecentSendersBlock(session, effectiveIds);

    const errorBlock = error ? `<p class="danger">${escapeHtml(error)}</p>` : "";
    const emptyWarning =
      effectiveSize === 0
        ? `<p class="danger"><strong>Warning:</strong> the effective allowlist is empty. The bot currently accepts ANY Telegram user. Add an ID below or set ALLOWED_TELEGRAM_USER_IDS.</p>`
        : "";

    const dbRows =
      dbUsers.length === 0
        ? `<tr><td colspan="4" class="muted">No database-backed allowed users.</td></tr>`
        : dbUsers
            .map(
              (u) => `<tr>
<td>${escapeHtml(u.telegramUserId)}</td>
<td>${escapeHtml(u.note ?? "")}</td>
<td>${escapeHtml(u.createdAt.toISOString())}</td>
<td><form method="POST" action="/allowlist/remove" style="border:none;padding:0;margin:0">
<input type="hidden" name="csrf" value="${escapeHtml(session.csrfToken)}">
<input type="hidden" name="telegramUserId" value="${escapeHtml(u.telegramUserId)}">
<button type="submit">Remove</button></form></td>
</tr>`,
            )
            .join("\n");

    const envRows =
      envIds.length === 0
        ? `<tr><td colspan="2" class="muted">None configured.</td></tr>`
        : envIds
            .map((id) => `<tr><td>${escapeHtml(id)}</td><td><span class="pill">break-glass (env)</span></td></tr>`)
            .join("\n");

    const body = `
${errorBlock}
${emptyWarning}
<p>The <strong>effective allowlist is the union</strong> of the env-provided break-glass IDs and the database-backed IDs below. Effective size: <strong>${escapeHtml(effectiveSize)}</strong>.</p>

${recentSendersBlock}

<h2>Database-backed allowed users</h2>
<table>
<thead><tr><th>Telegram ID</th><th>Note</th><th>Created</th><th>Action</th></tr></thead>
<tbody>
${dbRows}
</tbody>
</table>

<form method="POST" action="/allowlist/add">
<input type="hidden" name="csrf" value="${escapeHtml(session.csrfToken)}">
<label>Telegram user ID (1–32 digits)<br><input type="text" name="telegramUserId" inputmode="numeric" required></label>
<label>Note (optional, max ${NOTE_MAX_LENGTH} chars)<br><input type="text" name="note" maxlength="${NOTE_MAX_LENGTH}"></label>
<button type="submit">Add allowed user</button>
</form>

<h2>Env break-glass IDs (read-only)</h2>
<p class="muted">These come from <code>ALLOWED_TELEGRAM_USER_IDS</code>. They are always allowed and <strong>cannot be added or removed here</strong>. Change them in the environment.</p>
<table>
<thead><tr><th>Telegram ID</th><th>Source</th></tr></thead>
<tbody>
${envRows}
</tbody>
</table>`;

    this.sendHtml(res, 200, renderPage("Allowed Users", body), true);
  }

  private async renderAccountsPage(res: ServerResponse, session: Session, error?: string, notice?: string): Promise<void> {
    const accounts = await this.options.adminUserRepository.list();

    const errorBlock = error ? `<p class="danger">${escapeHtml(error)}</p>` : "";
    const noticeBlock = notice ? `<p class="pill">${escapeHtml(notice)}</p>` : "";
    const emptyWarning =
      accounts.length === 0
        ? `<p class="danger">No administrator accounts exist yet. Sign in with the break-glass <code>ADMIN_TOKEN</code> and create one here so the token can be retired.</p>`
        : "";

    const rows =
      accounts.length === 0
        ? `<tr><td colspan="4" class="muted">No accounts.</td></tr>`
        : accounts
            .map(
              (a) => `<tr>
<td>${escapeHtml(a.username)}</td>
<td>${escapeHtml(a.createdAt.toISOString())}</td>
<td>${escapeHtml(a.lastLoginAt ? a.lastLoginAt.toISOString() : "never")}</td>
<td><form method="POST" action="/accounts/delete" style="border:none;padding:0;margin:0">
<input type="hidden" name="csrf" value="${escapeHtml(session.csrfToken)}">
<input type="hidden" name="username" value="${escapeHtml(a.username)}">
<button type="submit">Delete</button></form></td>
</tr>`,
            )
            .join("\n");

    const body = `
${errorBlock}
${noticeBlock}
${emptyWarning}
<p>Administrator accounts sign in with a username and password. The <code>ADMIN_TOKEN</code> remains a break-glass login so you can never be locked out.</p>

<h2>Accounts</h2>
<table>
<thead><tr><th>Username</th><th>Created</th><th>Last login</th><th>Action</th></tr></thead>
<tbody>
${rows}
</tbody>
</table>

<h2>Create account</h2>
<form method="POST" action="/accounts/create">
<input type="hidden" name="csrf" value="${escapeHtml(session.csrfToken)}">
<label>Username (letters, digits, dot, underscore, hyphen; max 64)<br><input type="text" name="username" autocomplete="off" required></label>
<label>Password (min 12 characters)<br><input type="password" name="password" autocomplete="new-password" required></label>
<button type="submit">Create account</button>
</form>

<h2>Change password</h2>
<form method="POST" action="/accounts/password">
<input type="hidden" name="csrf" value="${escapeHtml(session.csrfToken)}">
<label>Username<br><input type="text" name="username" autocomplete="off" required></label>
<label>New password (min 12 characters)<br><input type="password" name="password" autocomplete="new-password" required></label>
<button type="submit">Change password</button>
</form>`;

    this.sendHtml(res, 200, renderPage("Accounts", body), true);
  }

  /** Validates CSRF + Origin for an account mutation. Returns parsed params or null (response already sent). */
  private async guardAccountMutation(
    req: IncomingMessage,
    res: ServerResponse,
    session: Session,
  ): Promise<URLSearchParams | null> {
    const body = await readBody(req);
    const params = new URLSearchParams(body);
    const csrf = params.get("csrf") ?? "";
    if (!timingSafeStringEqual(csrf, session.csrfToken)) {
      this.sendHtml(res, 403, renderPage("Forbidden", "<p class=\"danger\">CSRF validation failed.</p>"), true);
      return null;
    }
    if (!this.originAllowed(req)) {
      this.sendHtml(res, 403, renderPage("Forbidden", "<p class=\"danger\">Origin not allowed.</p>"), true);
      return null;
    }
    return params;
  }

  private async handleAccountCreate(req: IncomingMessage, res: ServerResponse, session: Session): Promise<void> {
    const params = await this.guardAccountMutation(req, res, session);
    if (!params) {
      return;
    }
    const username = (params.get("username") ?? "").trim();
    const password = params.get("password") ?? "";

    if (!USERNAME_PATTERN.test(username)) {
      await this.renderAccountsPage(
        res,
        session,
        "Username must be 1–64 characters: letters, digits, dot, underscore, hyphen.",
      );
      return;
    }
    try {
      assertPasswordStrength(password);
    } catch (error) {
      const message = error instanceof WeakPasswordError ? error.message : "Invalid password.";
      await this.renderAccountsPage(res, session, message);
      return;
    }
    const existing = await this.options.adminUserRepository.findByUsername(username);
    if (existing) {
      await this.renderAccountsPage(res, session, "An account with that username already exists.");
      return;
    }
    const passwordHash = hashPassword(password);
    await this.options.adminUserRepository.create(username, passwordHash);
    await this.renderAccountsPage(res, session, undefined, `Account "${username}" created.`);
  }

  private async handleAccountPassword(req: IncomingMessage, res: ServerResponse, session: Session): Promise<void> {
    const params = await this.guardAccountMutation(req, res, session);
    if (!params) {
      return;
    }
    const username = (params.get("username") ?? "").trim();
    const password = params.get("password") ?? "";

    try {
      assertPasswordStrength(password);
    } catch (error) {
      const message = error instanceof WeakPasswordError ? error.message : "Invalid password.";
      await this.renderAccountsPage(res, session, message);
      return;
    }
    const passwordHash = hashPassword(password);
    const updated = await this.options.adminUserRepository.updatePassword(username, passwordHash);
    if (!updated) {
      await this.renderAccountsPage(res, session, "No account with that username.");
      return;
    }
    await this.renderAccountsPage(res, session, undefined, `Password changed for "${username}".`);
  }

  private async handleAccountDelete(req: IncomingMessage, res: ServerResponse, session: Session): Promise<void> {
    const params = await this.guardAccountMutation(req, res, session);
    if (!params) {
      return;
    }
    const username = (params.get("username") ?? "").trim();

    // Refuse to delete the last remaining account so the account path is never
    // emptied out from under the operator.
    const total = await this.options.adminUserRepository.count();
    if (total <= 1) {
      await this.renderAccountsPage(
        res,
        session,
        "Refusing to delete the last remaining account. Create another account first.",
      );
      return;
    }
    const removed = await this.options.adminUserRepository.delete(username);
    if (!removed) {
      await this.renderAccountsPage(res, session, "No account with that username.");
      return;
    }
    await this.renderAccountsPage(res, session, undefined, `Account "${username}" deleted.`);
  }

  private async renderMonitoringPage(res: ServerResponse): Promise<void> {
    const dbIds = await this.safeDbIds();
    const effectiveSize = new Set([...this.options.envAllowedTelegramUserIds, ...dbIds]).size;
    const snap = await this.options.monitoringService.snapshot(effectiveSize);

    const dbStatus = snap.databaseConnected
      ? `<span class="pill">connected</span>`
      : `<span class="pill">disconnected</span> ${escapeHtml(snap.databaseError ?? "")}`;

    const batchRows =
      snap.counts.exposureBatchesByStatus.length === 0
        ? `<tr><td colspan="2" class="muted">No batches.</td></tr>`
        : snap.counts.exposureBatchesByStatus
            .map((s) => `<tr><td>${escapeHtml(s.status)}</td><td>${escapeHtml(s.count)}</td></tr>`)
            .join("\n");

    const senderRisk = snap.senderRisk
      ? `<ul>
<li>Batches stuck in <code>sending</code>: <strong>${escapeHtml(snap.senderRisk.stuckSending)}</strong></li>
<li>Batches with attempt_count &gt; 1: <strong>${escapeHtml(snap.senderRisk.retriedBatches)}</strong></li>
</ul>`
      : `<p class="muted">Sender risk unavailable.</p>`;

    const recentRows =
      snap.recentBatches.length === 0
        ? `<tr><td colspan="5" class="muted">No recent batches.</td></tr>`
        : snap.recentBatches
            .map(
              (b) => `<tr>
<td>${escapeHtml(b.id)}</td>
<td>${escapeHtml(b.status)}</td>
<td>${escapeHtml(b.scheduledFor ? b.scheduledFor.toISOString() : "")}</td>
<td>${escapeHtml(b.sentAt ? b.sentAt.toISOString() : "")}</td>
<td>${escapeHtml(b.attemptCount)}</td>
</tr>`,
            )
            .join("\n");

    const body = `
<h2>Database</h2>
<p>Connectivity: ${dbStatus}</p>
<p>Migrations table present: <strong>${escapeHtml(snap.migration.tableExists)}</strong> · applied: <strong>${escapeHtml(snap.migration.appliedCount)}</strong> · unresolved: <strong>${escapeHtml(snap.migration.unresolvedCount)}</strong></p>

<h2>Counts</h2>
<table>
<tbody>
<tr><th>Users</th><td>${escapeHtml(snap.counts.users ?? "unknown")}</td></tr>
<tr><th>Vocabulary items</th><td>${escapeHtml(snap.counts.vocabularyItems ?? "unknown")}</td></tr>
<tr><th>Review sessions</th><td>${escapeHtml(snap.counts.reviewSessions ?? "unknown")}</td></tr>
<tr><th>Review answers</th><td>${escapeHtml(snap.counts.reviewAnswers ?? "unknown")}</td></tr>
<tr><th>Effective allowlist size</th><td>${escapeHtml(snap.effectiveAllowlistSize)}</td></tr>
<tr><th>Bot service</th><td>${escapeHtml(snap.botServiceStatus)}</td></tr>
<tr><th>Admin network restriction</th><td>${escapeHtml(describeIpAllowlist(this.options.allowedIpRules ?? []))}</td></tr>
</tbody>
</table>

<h2>Exposure batches by status</h2>
<table>
<thead><tr><th>Status</th><th>Count</th></tr></thead>
<tbody>
${batchRows}
</tbody>
</table>

<h2>Sender risk</h2>
${senderRisk}

<h2>Recent exposure batches</h2>
<table>
<thead><tr><th>ID</th><th>Status</th><th>Scheduled for</th><th>Sent at</th><th>Attempts</th></tr></thead>
<tbody>
${recentRows}
</tbody>
</table>`;

    this.sendHtml(res, 200, renderPage("Monitoring", body), true);
  }

  /**
   * Render recent journal lines. The unit comes from a fixed allowlist and the
   * line count is clamped, so neither reaches the command as free text. Output
   * is redacted by LogService and HTML-escaped here.
   */
  private async renderLogsPage(res: ServerResponse, url: URL): Promise<void> {
    const unit = resolveUnit(url.searchParams.get("unit"));
    const lines = resolveLineCount(url.searchParams.get("lines"));

    const unitOptions = READABLE_UNIT_LIST.map(
      (info) =>
        `<option value="${escapeHtml(info.unit)}"${info.unit === unit ? " selected" : ""}>${escapeHtml(info.label)}</option>`,
    ).join("\n");

    const unitGuide = READABLE_UNIT_LIST.map(
      (info) =>
        `<li><strong>${escapeHtml(info.label)}</strong>${
          info.historical ? ` <span class="pill">historical</span>` : ""
        }<br><span class="muted">${escapeHtml(info.purpose)}</span></li>`,
    ).join("\n");

    const lineOptions = [50, 100, 200, 500]
      .map(
        (candidate) =>
          `<option value="${candidate}"${candidate === lines ? " selected" : ""}>${candidate}</option>`,
      )
      .join("\n");

    const controls = `
<ul>
${unitGuide}
</ul>
<p class="muted">Per-command activity (who messaged the bot, allowed or refused) is <strong>not</strong> in these journal logs. See the "Recent Telegram senders" section on the <a href="/">Allowlist page</a>.</p>
<form method="GET" action="/logs">
<label>Unit <select name="unit">${unitOptions}</select></label>
<label>Lines <select name="lines">${lineOptions}</select></label>
<button type="submit">View</button>
</form>`;

    if (!this.options.logService) {
      this.sendHtml(
        res,
        200,
        renderPage(
          "Logs",
          `${controls}<p class="muted">Log reading is not configured on this server.</p>`,
        ),
        true,
      );
      return;
    }

    const result = await this.options.logService.read({ unit, lines });
    const selectedInfo = describeUnit(unit);

    let output: string;
    if (result.error) {
      output = `<p class="muted">Could not read the journal: ${escapeHtml(result.error)}</p>`;
    } else if (result.text.trim().length === 0) {
      const emptyNote = selectedInfo.historical
        ? ` This unit is historical, so an empty view is expected.`
        : "";
      output = `<p class="muted">No log lines for ${escapeHtml(selectedInfo.label)}.${emptyNote}</p>`;
    } else {
      output = `<pre>${escapeHtml(result.text)}</pre>`;
    }

    const historicalMarker = selectedInfo.historical ? ` <span class="pill">historical</span>` : "";
    const body = `
${controls}
<p class="muted">Showing the last ${escapeHtml(result.lines)} lines of <strong>${escapeHtml(selectedInfo.label)}</strong>${historicalMarker} (<code>${escapeHtml(result.unit)}</code>). Secrets are redacted before display.</p>
${output}`;

    this.sendHtml(res, 200, renderPage("Logs", body), true);
  }

  private async safeDbIds(): Promise<string[]> {
    try {
      return await this.options.allowlistRepository.listAllowedTelegramUserIds();
    } catch {
      return [];
    }
  }

  private sessionFromRequest(req: IncomingMessage): Session | null {
    const cookieHeader = req.headers.cookie;
    if (!cookieHeader) {
      return null;
    }
    const id = parseCookie(cookieHeader, SESSION_COOKIE);
    if (!id) {
      return null;
    }
    return this.sessions.get(id) ?? null;
  }

  private send(res: ServerResponse, status: number, contentType: string, body: string): void {
    res.statusCode = status;
    res.setHeader("Content-Type", contentType);
    for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
      res.setHeader(key, value);
    }
    res.end(body);
  }

  private sendHtml(res: ServerResponse, status: number, html: string, _authenticated: boolean): void {
    this.send(res, status, "text/html; charset=utf-8", html);
  }

  private redirect(res: ServerResponse, location: string): void {
    res.statusCode = 303;
    res.setHeader("Location", location);
    for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
      res.setHeader(key, value);
    }
    res.end();
  }

  private clearCookie(res: ServerResponse): void {
    res.setHeader("Set-Cookie", `${SESSION_COOKIE}=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0`);
  }
}

/** Reads a request body with a hard size cap to avoid unbounded buffering. */
export function readBody(req: IncomingMessage, maxBytes = 64 * 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error("Request body too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function parseCookie(header: string, name: string): string | null {
  for (const part of header.split(";")) {
    const [rawKey, ...rest] = part.trim().split("=");
    if (rawKey === name) {
      return rest.join("=");
    }
  }
  return null;
}
