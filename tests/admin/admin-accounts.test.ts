import { afterEach, describe, expect, it, vi } from "vitest";
import type { AdminUserRepository } from "../../src/admin/admin-user-repository.js";
import { InMemoryAdminUserRepository } from "../../src/admin/in-memory-admin-user-repository.js";
import { InMemoryAllowlistRepository } from "../../src/admin/in-memory-allowlist-repository.js";
import { LoginRateLimiter } from "../../src/admin/login-rate-limiter.js";
import type { MonitoringSnapshot } from "../../src/admin/monitoring-service.js";
import { hashPassword } from "../../src/admin/password.js";
import { AdminServer } from "../../src/admin/server.js";

const STRONG_TOKEN = "test-admin-token-abcdefghijklmnopqrst"; // >= 32 chars
const GOOD_PASSWORD = "a-strong-enough-password"; // >= 12 chars

function fakeSnapshot(effectiveAllowlistSize: number): MonitoringSnapshot {
  return {
    databaseConnected: true,
    databaseError: null,
    migration: { tableExists: true, appliedCount: 8, unresolvedCount: 0 },
    counts: {
      users: 0,
      vocabularyItems: 0,
      reviewSessions: 0,
      reviewAnswers: 0,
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
  adminUsers: AdminUserRepository;
  rateLimiter: LoginRateLimiter;
};

async function startServer(
  overrides: { adminUsers?: AdminUserRepository; now?: () => number } = {},
): Promise<Harness> {
  const adminUsers = overrides.adminUsers ?? new InMemoryAdminUserRepository();
  const monitoringService = { snapshot: vi.fn(async (size: number) => fakeSnapshot(size)) };
  let counter = 0;
  const rateLimiter = new LoginRateLimiter(overrides.now ? { now: overrides.now } : {});

  const server = new AdminServer({
    adminToken: STRONG_TOKEN,
    bindHost: "127.0.0.1",
    port: 0,
    hostIsLoopback: true,
    allowlistRepository: new InMemoryAllowlistRepository(),
    adminUserRepository: adminUsers,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    monitoringService: monitoringService as any,
    envAllowedTelegramUserIds: [],
    randomId: () => `id-${++counter}`,
    loginRateLimiter: rateLimiter,
    logger: { log: () => {}, warn: () => {}, error: () => {} },
  });
  const address = await server.listen();
  return { server, baseUrl: `http://127.0.0.1:${address.port}`, adminUsers, rateLimiter };
}

async function post(baseUrl: string, path: string, fields: Record<string, string>, cookie?: string) {
  return fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      ...(cookie ? { cookie } : {}),
    },
    body: new URLSearchParams(fields),
    redirect: "manual",
  });
}

/** Break-glass login; returns cookie + CSRF read from the accounts page. */
async function loginBreakGlass(baseUrl: string): Promise<{ cookie: string; csrf: string }> {
  const res = await post(baseUrl, "/login", { password: STRONG_TOKEN });
  const cookie = (res.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
  const page = await fetch(`${baseUrl}/accounts`, { headers: { cookie } });
  const html = await page.text();
  const match = html.match(/name="csrf" value="([^"]+)"/);
  return { cookie, csrf: match?.[1] ?? "" };
}

describe("AdminServer account login", () => {
  let harness: Harness;
  afterEach(async () => {
    if (harness) {
      await harness.server.close();
    }
  });

  it("logs in with a username + password account and records the login", async () => {
    const adminUsers = new InMemoryAdminUserRepository();
    await adminUsers.create("alice", hashPassword(GOOD_PASSWORD));
    harness = await startServer({ adminUsers });

    const res = await post(harness.baseUrl, "/login", { username: "alice", password: GOOD_PASSWORD });
    expect(res.status).toBe(303);
    expect(res.headers.get("set-cookie") ?? "").toContain("admin_session=");
    expect((await adminUsers.findByUsername("alice"))?.lastLoginAt).not.toBeNull();
  });

  it("rejects a wrong password with a generic 401 message", async () => {
    const adminUsers = new InMemoryAdminUserRepository();
    await adminUsers.create("alice", hashPassword(GOOD_PASSWORD));
    harness = await startServer({ adminUsers });

    const res = await post(harness.baseUrl, "/login", { username: "alice", password: "wrong-password" });
    expect(res.status).toBe(401);
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(await res.text()).toContain("Invalid username or password.");
  });

  it("returns the SAME generic failure for an unknown username and still verifies", async () => {
    const findSpy = vi.fn(async () => null);
    const adminUsers = {
      findByUsername: findSpy,
      create: vi.fn(),
      updatePassword: vi.fn(),
      recordLogin: vi.fn(),
      list: vi.fn(async () => []),
      delete: vi.fn(),
      count: vi.fn(async () => 0),
    } as unknown as AdminUserRepository;
    harness = await startServer({ adminUsers });

    const res = await post(harness.baseUrl, "/login", { username: "ghost", password: "wrong-password" });
    expect(res.status).toBe(401);
    expect(await res.text()).toContain("Invalid username or password.");
    // The repository was consulted; verification proceeds against the decoy hash.
    expect(findSpy).toHaveBeenCalledWith("ghost");
  });

  it("accepts the break-glass token even when no account exists", async () => {
    harness = await startServer();
    const res = await post(harness.baseUrl, "/login", { password: STRONG_TOKEN });
    expect(res.status).toBe(303);
    expect(res.headers.get("set-cookie") ?? "").toContain("admin_session=");
  });

  it("returns 429 after 10 failures within the window and clears on success", async () => {
    let now = 1_000_000;
    const adminUsers = new InMemoryAdminUserRepository();
    await adminUsers.create("alice", hashPassword(GOOD_PASSWORD));
    harness = await startServer({ adminUsers, now: () => now });

    for (let i = 0; i < 10; i += 1) {
      const res = await post(harness.baseUrl, "/login", { username: "alice", password: "nope" });
      expect(res.status).toBe(401);
    }
    const blocked = await post(harness.baseUrl, "/login", { username: "alice", password: GOOD_PASSWORD });
    expect(blocked.status).toBe(429);

    // Advance past the window; the correct password now succeeds and clears the counter.
    now += 15 * 60 * 1000 + 1;
    const ok = await post(harness.baseUrl, "/login", { username: "alice", password: GOOD_PASSWORD });
    expect(ok.status).toBe(303);
    const after = await post(harness.baseUrl, "/login", { username: "alice", password: "nope" });
    expect(after.status).toBe(401); // counter was cleared, not blocked
  });
});

describe("AdminServer /accounts management", () => {
  let harness: Harness;
  afterEach(async () => {
    if (harness) {
      await harness.server.close();
    }
  });

  it("requires authentication for /accounts", async () => {
    harness = await startServer();
    const res = await fetch(`${harness.baseUrl}/accounts`, { redirect: "manual" });
    expect(res.status).toBe(401);
  });

  it("requires a valid CSRF token to create an account", async () => {
    harness = await startServer();
    const { cookie } = await loginBreakGlass(harness.baseUrl);
    const res = await post(harness.baseUrl, "/accounts/create", { csrf: "bogus", username: "bob", password: GOOD_PASSWORD }, cookie);
    expect(res.status).toBe(403);
    expect(await res.text()).toContain("CSRF");
    expect(await harness.adminUsers.count()).toBe(0);
  });

  it("creates an account and rejects a too-short password", async () => {
    harness = await startServer();
    const { cookie, csrf } = await loginBreakGlass(harness.baseUrl);

    const tooShort = await post(harness.baseUrl, "/accounts/create", { csrf, username: "bob", password: "short" }, cookie);
    expect(tooShort.status).toBe(200);
    expect(await tooShort.text()).toContain("at least 12 characters");
    expect(await harness.adminUsers.count()).toBe(0);

    const ok = await post(harness.baseUrl, "/accounts/create", { csrf, username: "bob", password: GOOD_PASSWORD }, cookie);
    expect(ok.status).toBe(200);
    expect(await harness.adminUsers.count()).toBe(1);
  });

  it("changes a password through the UI", async () => {
    const adminUsers = new InMemoryAdminUserRepository();
    await adminUsers.create("bob", hashPassword(GOOD_PASSWORD));
    harness = await startServer({ adminUsers });
    const { cookie, csrf } = await loginBreakGlass(harness.baseUrl);

    const newPassword = "another-strong-password";
    const res = await post(harness.baseUrl, "/accounts/password", { csrf, username: "bob", password: newPassword }, cookie);
    expect(res.status).toBe(200);
    const hash = (await adminUsers.findByUsername("bob"))?.passwordHash ?? "";
    expect(hash.startsWith("scrypt$")).toBe(true);
  });

  it("refuses to delete the last remaining account", async () => {
    const adminUsers = new InMemoryAdminUserRepository();
    await adminUsers.create("only", hashPassword(GOOD_PASSWORD));
    harness = await startServer({ adminUsers });
    const { cookie, csrf } = await loginBreakGlass(harness.baseUrl);

    const res = await post(harness.baseUrl, "/accounts/delete", { csrf, username: "only" }, cookie);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("Refusing to delete the last remaining account");
    expect(await adminUsers.count()).toBe(1);
  });

  it("deletes a non-last account", async () => {
    const adminUsers = new InMemoryAdminUserRepository();
    await adminUsers.create("a", hashPassword(GOOD_PASSWORD));
    await adminUsers.create("b", hashPassword(GOOD_PASSWORD));
    harness = await startServer({ adminUsers });
    const { cookie, csrf } = await loginBreakGlass(harness.baseUrl);

    const res = await post(harness.baseUrl, "/accounts/delete", { csrf, username: "a" }, cookie);
    expect(res.status).toBe(200);
    expect(await adminUsers.count()).toBe(1);
    expect(await adminUsers.findByUsername("a")).toBeNull();
  });

  it("never renders a password hash on the accounts page", async () => {
    const adminUsers = new InMemoryAdminUserRepository();
    const hash = hashPassword(GOOD_PASSWORD);
    await adminUsers.create("bob", hash);
    harness = await startServer({ adminUsers });
    const { cookie } = await loginBreakGlass(harness.baseUrl);

    const html = await (await fetch(`${harness.baseUrl}/accounts`, { headers: { cookie } })).text();
    expect(html).toContain("bob");
    expect(html).not.toContain(hash);
    expect(html).not.toContain("scrypt$");
  });

  it("rejects GET on account mutation routes with 405", async () => {
    harness = await startServer();
    const { cookie } = await loginBreakGlass(harness.baseUrl);
    for (const path of ["/accounts/create", "/accounts/password", "/accounts/delete"]) {
      const res = await fetch(`${harness.baseUrl}${path}`, { headers: { cookie }, redirect: "manual" });
      expect(res.status).toBe(405);
    }
  });
});
