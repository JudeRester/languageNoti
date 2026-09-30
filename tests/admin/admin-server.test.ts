import { afterEach, describe, expect, it, vi } from "vitest";
import type { AllowedTelegramUserRecord, AllowlistRepository } from "../../src/admin/allowlist-repository.js";
import type { AdminUserRepository } from "../../src/admin/admin-user-repository.js";
import { InMemoryAdminUserRepository } from "../../src/admin/in-memory-admin-user-repository.js";
import { InMemoryAllowlistRepository } from "../../src/admin/in-memory-allowlist-repository.js";
import type { MonitoringSnapshot } from "../../src/admin/monitoring-service.js";
import { AdminServer, timingSafeStringEqual } from "../../src/admin/server.js";

const STRONG_TOKEN = "test-admin-token-abcdefghijklmnopqrst"; // >= 32 chars

function fakeSnapshot(effectiveAllowlistSize: number): MonitoringSnapshot {
  return {
    databaseConnected: true,
    databaseError: null,
    migration: { tableExists: true, appliedCount: 7, unresolvedCount: 0 },
    counts: {
      users: 1,
      vocabularyItems: 2,
      reviewSessions: 3,
      reviewAnswers: 4,
      exposureBatchesByStatus: [{ status: "sent", count: 5 }],
    },
    senderRisk: { stuckSending: 0, retriedBatches: 0 },
    recentBatches: [],
    effectiveAllowlistSize,
    botServiceStatus: "active",
  };
}

type FakeMonitoring = {
  snapshot: (size: number) => Promise<MonitoringSnapshot>;
};

type Harness = {
  server: AdminServer;
  baseUrl: string;
  repo: AllowlistRepository;
  adminUsers: AdminUserRepository;
  monitoringSnapshotSpy: ReturnType<typeof vi.fn>;
};

async function startServer(
  overrides: {
    repo?: AllowlistRepository;
    adminUsers?: AdminUserRepository;
    envIds?: string[];
    randomId?: () => string;
  } = {},
): Promise<Harness> {
  const repo = overrides.repo ?? new InMemoryAllowlistRepository();
  const adminUsers = overrides.adminUsers ?? new InMemoryAdminUserRepository();
  const monitoringSnapshotSpy = vi.fn(async (size: number) => fakeSnapshot(size));
  const monitoringService = { snapshot: monitoringSnapshotSpy } as unknown as FakeMonitoring;

  let counter = 0;
  const randomId = overrides.randomId ?? (() => `id-${++counter}`);

  const server = new AdminServer({
    adminToken: STRONG_TOKEN,
    bindHost: "127.0.0.1",
    port: 0,
    hostIsLoopback: true,
    allowlistRepository: repo,
    adminUserRepository: adminUsers,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    monitoringService: monitoringService as any,
    envAllowedTelegramUserIds: overrides.envIds ?? [],
    randomId,
    logger: { log: () => {}, warn: () => {}, error: () => {} },
  });
  const address = await server.listen();
  return {
    server,
    baseUrl: `http://127.0.0.1:${address.port}`,
    repo,
    adminUsers,
    monitoringSnapshotSpy,
  };
}

/** Logs in via the break-glass token (password field) and returns cookie + CSRF from the allowlist page. */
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

describe("timingSafeStringEqual", () => {
  it("returns true for equal strings and false otherwise, including different lengths", () => {
    expect(timingSafeStringEqual("abc", "abc")).toBe(true);
    expect(timingSafeStringEqual("abc", "abd")).toBe(false);
    expect(timingSafeStringEqual("abc", "abcdef")).toBe(false);
    expect(timingSafeStringEqual("", "x")).toBe(false);
  });
});

describe("AdminServer", () => {
  let harness: Harness;

  afterEach(async () => {
    if (harness) {
      await harness.server.close();
    }
  });

  it("returns 401 for an unauthenticated protected route and performs no repository call", async () => {
    const listSpy = vi.fn(async (): Promise<AllowedTelegramUserRecord[]> => []);
    const idsSpy = vi.fn(async (): Promise<string[]> => []);
    const repo: AllowlistRepository = {
      listAllowedUsers: listSpy,
      listAllowedTelegramUserIds: idsSpy,
      addAllowedUser: vi.fn(),
      removeAllowedUser: vi.fn(),
    };
    harness = await startServer({ repo });

    const res = await fetch(`${harness.baseUrl}/`, { redirect: "manual" });
    expect(res.status).toBe(401);
    expect(listSpy).not.toHaveBeenCalled();
    expect(idsSpy).not.toHaveBeenCalled();
    expect(harness.monitoringSnapshotSpy).not.toHaveBeenCalled();
  });

  it("returns 401 for an unauthenticated monitoring route and performs no repository call", async () => {
    const idsSpy = vi.fn(async (): Promise<string[]> => []);
    const repo: AllowlistRepository = {
      listAllowedUsers: vi.fn(),
      listAllowedTelegramUserIds: idsSpy,
      addAllowedUser: vi.fn(),
      removeAllowedUser: vi.fn(),
    };
    harness = await startServer({ repo });

    const res = await fetch(`${harness.baseUrl}/monitoring`, { redirect: "manual" });
    expect(res.status).toBe(401);
    expect(idsSpy).not.toHaveBeenCalled();
    expect(harness.monitoringSnapshotSpy).not.toHaveBeenCalled();
  });

  it("logs in with the break-glass token and sets an HttpOnly SameSite=Strict cookie", async () => {
    harness = await startServer();
    const res = await fetch(`${harness.baseUrl}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ password: STRONG_TOKEN }),
      redirect: "manual",
    });
    expect(res.status).toBe(303);
    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("admin_session=");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Strict");
    expect(setCookie).toContain("Path=/");
  });

  it("rejects a wrong password with a generic 401 and no cookie", async () => {
    harness = await startServer();
    const res = await fetch(`${harness.baseUrl}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ username: "nobody", password: "wrong-password" }),
      redirect: "manual",
    });
    expect(res.status).toBe(401);
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(await res.text()).toContain("Invalid username or password.");
  });

  it("adds an allowed user through the repository port", async () => {
    harness = await startServer();
    const { cookie, csrf } = await login(harness.baseUrl);
    const res = await fetch(`${harness.baseUrl}/allowlist/add`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", cookie },
      body: new URLSearchParams({ csrf, telegramUserId: "123456", note: "operator" }),
      redirect: "manual",
    });
    expect(res.status).toBe(303);
    expect(await harness.repo.listAllowedTelegramUserIds()).toEqual(["123456"]);
    const users = await harness.repo.listAllowedUsers();
    expect(users[0]?.note).toBe("operator");
  });

  it("removes an allowed user through the repository port", async () => {
    harness = await startServer();
    await harness.repo.addAllowedUser("999", "temp");
    const { cookie, csrf } = await login(harness.baseUrl);
    const res = await fetch(`${harness.baseUrl}/allowlist/remove`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", cookie },
      body: new URLSearchParams({ csrf, telegramUserId: "999" }),
      redirect: "manual",
    });
    expect(res.status).toBe(303);
    expect(await harness.repo.listAllowedTelegramUserIds()).toEqual([]);
  });

  it("rejects an invalid Telegram ID and does not call the repository mutation", async () => {
    const addSpy = vi.fn(async (id: string, note?: string): Promise<AllowedTelegramUserRecord> => ({
      telegramUserId: id,
      note: note ?? null,
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
    const repo: AllowlistRepository = {
      listAllowedUsers: vi.fn(async () => []),
      listAllowedTelegramUserIds: vi.fn(async () => []),
      addAllowedUser: addSpy,
      removeAllowedUser: vi.fn(async () => false),
    };
    harness = await startServer({ repo });
    const { cookie, csrf } = await login(harness.baseUrl);
    const res = await fetch(`${harness.baseUrl}/allowlist/add`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", cookie },
      body: new URLSearchParams({ csrf, telegramUserId: "not-a-number" }),
      redirect: "manual",
    });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("1–32 digits");
    expect(addSpy).not.toHaveBeenCalled();
  });

  it("rejects a mutation POST without a valid CSRF token", async () => {
    const addSpy = vi.fn();
    const repo: AllowlistRepository = {
      listAllowedUsers: vi.fn(async () => []),
      listAllowedTelegramUserIds: vi.fn(async () => []),
      addAllowedUser: addSpy,
      removeAllowedUser: vi.fn(async () => false),
    };
    harness = await startServer({ repo });
    const { cookie } = await login(harness.baseUrl);
    const res = await fetch(`${harness.baseUrl}/allowlist/add`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", cookie },
      body: new URLSearchParams({ csrf: "bogus", telegramUserId: "123" }),
      redirect: "manual",
    });
    expect(res.status).toBe(403);
    expect(await res.text()).toContain("CSRF");
    expect(addSpy).not.toHaveBeenCalled();
  });

  it("accepts a same-origin mutation whose Origin is the opaque literal \"null\" when CSRF is valid", async () => {
    harness = await startServer();
    const { cookie, csrf } = await login(harness.baseUrl);
    const res = await fetch(`${harness.baseUrl}/allowlist/add`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        cookie,
        origin: "null",
      },
      body: new URLSearchParams({ csrf, telegramUserId: "246810" }),
      redirect: "manual",
    });
    expect(res.status).toBe(303);
    expect(await harness.repo.listAllowedTelegramUserIds()).toEqual(["246810"]);
  });

  it("rejects a genuine cross-origin mutation even with a valid CSRF token", async () => {
    const addSpy = vi.fn();
    const repo: AllowlistRepository = {
      listAllowedUsers: vi.fn(async () => []),
      listAllowedTelegramUserIds: vi.fn(async () => []),
      addAllowedUser: addSpy,
      removeAllowedUser: vi.fn(async () => false),
    };
    harness = await startServer({ repo });
    const { cookie, csrf } = await login(harness.baseUrl);
    const res = await fetch(`${harness.baseUrl}/allowlist/add`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        cookie,
        origin: "http://evil.example.com",
      },
      body: new URLSearchParams({ csrf, telegramUserId: "135791" }),
      redirect: "manual",
    });
    expect(res.status).toBe(403);
    expect(await res.text()).toContain("Origin not allowed");
    expect(addSpy).not.toHaveBeenCalled();
  });

  it("rejects GET on mutating routes with 405", async () => {
    harness = await startServer();
    const { cookie } = await login(harness.baseUrl);
    const res = await fetch(`${harness.baseUrl}/allowlist/add`, {
      headers: { cookie },
      redirect: "manual",
    });
    expect(res.status).toBe(405);
  });

  it("escapes a note containing <script> in output", async () => {
    harness = await startServer();
    await harness.repo.addAllowedUser("321", "<script>alert('x')</script>");
    const { cookie } = await login(harness.baseUrl);
    const page = await fetch(`${harness.baseUrl}/`, { headers: { cookie } });
    const html = await page.text();
    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&lt;script&gt;");
  });

  it("never renders secrets in any response body", async () => {
    harness = await startServer({ envIds: ["555"] });
    const { cookie } = await login(harness.baseUrl);
    const allowlist = await (await fetch(`${harness.baseUrl}/`, { headers: { cookie } })).text();
    const monitoring = await (await fetch(`${harness.baseUrl}/monitoring`, { headers: { cookie } })).text();
    const loginPage = await (await fetch(`${harness.baseUrl}/login`)).text();
    for (const body of [allowlist, monitoring, loginPage]) {
      expect(body).not.toContain(STRONG_TOKEN);
      expect(body).not.toContain("ADMIN_TOKEN");
      expect(body).not.toContain("DATABASE_URL");
      expect(body).not.toContain("TELEGRAM_BOT_TOKEN");
    }
  });

  it("warns that the bot accepts any user when the effective allowlist is empty", async () => {
    harness = await startServer({ envIds: [] });
    const { cookie } = await login(harness.baseUrl);
    const html = await (await fetch(`${harness.baseUrl}/`, { headers: { cookie } })).text();
    expect(html).toContain("accepts ANY Telegram user");
  });

  it("displays env break-glass IDs as read-only", async () => {
    harness = await startServer({ envIds: ["777"] });
    const { cookie } = await login(harness.baseUrl);
    const html = await (await fetch(`${harness.baseUrl}/`, { headers: { cookie } })).text();
    expect(html).toContain("777");
    expect(html).toContain("break-glass");
  });

  it("sends strict security headers on authenticated pages", async () => {
    harness = await startServer();
    const { cookie } = await login(harness.baseUrl);
    const res = await fetch(`${harness.baseUrl}/`, { headers: { cookie } });
    expect(res.headers.get("content-security-policy")).toBe(
      "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'",
    );
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("renders the monitoring page for an authenticated session", async () => {
    harness = await startServer({ envIds: ["1", "2"] });
    const { cookie } = await login(harness.baseUrl);
    const res = await fetch(`${harness.baseUrl}/monitoring`, { headers: { cookie } });
    expect(res.status).toBe(200);
    expect(harness.monitoringSnapshotSpy).toHaveBeenCalledWith(2);
    const html = await res.text();
    expect(html).toContain("Monitoring");
    expect(html).toContain("connected");
  });
});
