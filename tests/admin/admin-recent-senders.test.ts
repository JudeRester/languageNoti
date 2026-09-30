import { afterEach, describe, expect, it, vi } from "vitest";
import type { AdminUserRepository } from "../../src/admin/admin-user-repository.js";
import type { AllowlistRepository } from "../../src/admin/allowlist-repository.js";
import type { CommandAttemptRepository } from "../../src/admin/command-attempt-repository.js";
import { InMemoryAdminUserRepository } from "../../src/admin/in-memory-admin-user-repository.js";
import { InMemoryAllowlistRepository } from "../../src/admin/in-memory-allowlist-repository.js";
import { InMemoryCommandAttemptRepository } from "../../src/admin/in-memory-command-attempt-repository.js";
import type { MonitoringSnapshot } from "../../src/admin/monitoring-service.js";
import { AdminServer } from "../../src/admin/server.js";

const STRONG_TOKEN = "test-admin-token-abcdefghijklmnopqrst"; // >= 32 chars

function fakeSnapshot(effectiveAllowlistSize: number): MonitoringSnapshot {
  return {
    databaseConnected: true,
    databaseError: null,
    migration: { tableExists: true, appliedCount: 9, unresolvedCount: 0 },
    counts: {
      users: 1,
      vocabularyItems: 2,
      reviewSessions: 3,
      reviewAnswers: 4,
      exposureBatchesByStatus: [],
    },
    senderRisk: { stuckSending: 0, retriedBatches: 0 },
    recentBatches: [],
    effectiveAllowlistSize,
    botServiceStatus: "active",
  };
}

type Harness = {
  server: AdminServer;
  baseUrl: string;
  repo: AllowlistRepository;
  attempts: CommandAttemptRepository;
};

async function startServer(
  overrides: {
    repo?: AllowlistRepository;
    adminUsers?: AdminUserRepository;
    envIds?: string[];
    attempts?: CommandAttemptRepository;
    logService?: unknown;
  } = {},
): Promise<Harness> {
  const repo = overrides.repo ?? new InMemoryAllowlistRepository();
  const adminUsers = overrides.adminUsers ?? new InMemoryAdminUserRepository();
  const attempts = overrides.attempts ?? new InMemoryCommandAttemptRepository();
  const monitoringService = { snapshot: vi.fn(async (size: number) => fakeSnapshot(size)) };

  let counter = 0;
  const server = new AdminServer({
    adminToken: STRONG_TOKEN,
    bindHost: "127.0.0.1",
    port: 0,
    hostIsLoopback: true,
    allowlistRepository: repo,
    adminUserRepository: adminUsers,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    monitoringService: monitoringService as any,
    commandAttemptRepository: attempts,
    envAllowedTelegramUserIds: overrides.envIds ?? [],
    randomId: () => `id-${++counter}`,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    logService: overrides.logService as any,
    logger: { log: () => {}, warn: () => {}, error: () => {} },
  });
  const address = await server.listen();
  return {
    server,
    baseUrl: `http://127.0.0.1:${address.port}`,
    repo,
    attempts,
  };
}

async function login(baseUrl: string): Promise<{ cookie: string; csrf: string }> {
  const res = await fetch(`${baseUrl}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ password: STRONG_TOKEN }),
    redirect: "manual",
  });
  const setCookie = res.headers.get("set-cookie") ?? "";
  const cookie = setCookie.split(";")[0] ?? "";
  const page = await fetch(`${baseUrl}/`, { headers: { cookie } });
  const html = await page.text();
  const match = html.match(/name="csrf" value="([^"]+)"/);
  return { cookie, csrf: match?.[1] ?? "" };
}

/** Fake journal reader so the logs page can render without a real journalctl. */
class FakeLogService {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async read(query: { unit: any; lines: number }): Promise<any> {
    return { unit: query.unit, lines: query.lines, text: "" };
  }
}

describe("recent Telegram senders section", () => {
  let harness: Harness;

  afterEach(async () => {
    if (harness) {
      await harness.server.close();
    }
  });

  it("renders recent senders with ID, last command, outcome, and count", async () => {
    harness = await startServer();
    await harness.attempts.record({
      telegramUserId: "424242",
      username: "curious",
      firstName: "Kim",
      command: "/help",
      outcome: "refused",
      occurredAt: new Date("2026-09-28T10:00:00Z"),
    });
    await harness.attempts.record({
      telegramUserId: "424242",
      username: "curious",
      firstName: "Kim",
      command: "/add",
      outcome: "refused",
      occurredAt: new Date("2026-09-28T11:00:00Z"),
    });
    const { cookie } = await login(harness.baseUrl);
    const html = await (await fetch(`${harness.baseUrl}/`, { headers: { cookie } })).text();

    expect(html).toContain("Recent Telegram senders");
    expect(html).toContain("424242");
    expect(html).toContain("/add"); // last command (most recent)
    expect(html).toContain("refused");
    expect(html).toContain("@curious");
    // attempt count of 2 rendered in the row
    expect(html).toMatch(/<td>2<\/td>/);
  });

  it("shows the already-allowed state and no add button for a sender on the effective allowlist", async () => {
    harness = await startServer({ envIds: ["777"] });
    await harness.attempts.record({
      telegramUserId: "777",
      username: "known",
      firstName: null,
      command: "/today",
      outcome: "allowed",
      occurredAt: new Date("2026-09-28T12:00:00Z"),
    });
    const { cookie } = await login(harness.baseUrl);
    const html = await (await fetch(`${harness.baseUrl}/`, { headers: { cookie } })).text();

    expect(html).toContain("already allowed");
    // The senders row for 777 must not carry an add button posting its ID.
    const sendersSection = html.slice(html.indexOf("Recent Telegram senders"), html.indexOf("Database-backed"));
    expect(sendersSection).not.toContain('name="telegramUserId" value="777"');
  });

  it("renders a one-click add form whose value is the exact Telegram user ID for a not-yet-allowed sender", async () => {
    harness = await startServer();
    await harness.attempts.record({
      telegramUserId: "555111",
      username: null,
      firstName: "Stranger",
      command: "(message)",
      outcome: "refused",
      occurredAt: new Date("2026-09-28T13:00:00Z"),
    });
    const { cookie } = await login(harness.baseUrl);
    const html = await (await fetch(`${harness.baseUrl}/`, { headers: { cookie } })).text();

    const sendersSection = html.slice(html.indexOf("Recent Telegram senders"), html.indexOf("Database-backed"));
    expect(sendersSection).toContain('action="/allowlist/add"');
    expect(sendersSection).toContain('name="telegramUserId" value="555111"');
    expect(sendersSection).toContain("Allow this ID");
  });

  it("the one-click add path still requires a valid CSRF token", async () => {
    harness = await startServer();
    await harness.attempts.record({
      telegramUserId: "888",
      username: null,
      firstName: null,
      command: "/start",
      outcome: "refused",
      occurredAt: new Date("2026-09-28T14:00:00Z"),
    });
    const { cookie } = await login(harness.baseUrl);
    const res = await fetch(`${harness.baseUrl}/allowlist/add`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", cookie },
      body: new URLSearchParams({ csrf: "bogus", telegramUserId: "888" }),
      redirect: "manual",
    });
    expect(res.status).toBe(403);
    expect(await res.text()).toContain("CSRF");
    expect(await harness.repo.listAllowedTelegramUserIds()).toEqual([]);
  });

  it("the one-click add with a valid CSRF token adds the exact ID via the existing mutation", async () => {
    harness = await startServer();
    await harness.attempts.record({
      telegramUserId: "999000",
      username: null,
      firstName: null,
      command: "/start",
      outcome: "refused",
      occurredAt: new Date("2026-09-28T15:00:00Z"),
    });
    const { cookie, csrf } = await login(harness.baseUrl);
    const res = await fetch(`${harness.baseUrl}/allowlist/add`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", cookie },
      body: new URLSearchParams({ csrf, telegramUserId: "999000", note: "added from recent senders" }),
      redirect: "manual",
    });
    expect(res.status).toBe(303);
    expect(await harness.repo.listAllowedTelegramUserIds()).toEqual(["999000"]);
  });

  it("HTML-escapes a sender username containing <script>", async () => {
    harness = await startServer();
    await harness.attempts.record({
      telegramUserId: "13",
      username: "<script>alert('x')</script>",
      firstName: null,
      command: "/help",
      outcome: "refused",
      occurredAt: new Date("2026-09-28T16:00:00Z"),
    });
    const { cookie } = await login(harness.baseUrl);
    const html = await (await fetch(`${harness.baseUrl}/`, { headers: { cookie } })).text();
    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&lt;script&gt;");
  });

  it("renders a helpful empty state when there are no recorded senders", async () => {
    harness = await startServer();
    const { cookie } = await login(harness.baseUrl);
    const html = await (await fetch(`${harness.baseUrl}/`, { headers: { cookie } })).text();
    expect(html).toContain("Recent Telegram senders");
    expect(html).toContain("once someone messages the bot");
  });
});

describe("logs page unit labels", () => {
  let harness: Harness;

  afterEach(async () => {
    if (harness) {
      await harness.server.close();
    }
  });

  it("shows human labels and the historical marker for the pilot unit", async () => {
    harness = await startServer({ logService: new FakeLogService() });
    const { cookie } = await login(harness.baseUrl);
    const html = await (
      await fetch(`${harness.baseUrl}/logs?unit=language-noti-pilot.service`, { headers: { cookie } })
    ).text();

    expect(html).toContain("Telegram bot (live activity)");
    expect(html).toContain("One-user pilot coordinator (historical)");
    expect(html).toContain("historical");
    // The per-command redirection note points at the recent-senders section.
    expect(html).toContain("Recent Telegram senders");
    expect(html).toContain("not");
  });
});
