import type { Update } from "grammy/types";
import { describe, expect, it, vi } from "vitest";
import { ACCESS_REFUSAL_MESSAGE, createBot } from "../../src/bot/grammy-bot.js";
import type { AllowlistSource } from "../../src/bot/grammy-bot.js";
import { InMemoryAllowlistRepository } from "../../src/admin/in-memory-allowlist-repository.js";
import type { CommandService } from "../../src/bot/command-service.js";
import type { ReviewService } from "../../src/review/review-service.js";

const ENV_ID = 111;
const DB_ID = 222;
const STRANGER_ID = 999;
const CACHE_TTL_MS = 5000;

function fakeCommandService() {
  const start = vi.fn(async () => ({ text: "Welcome." }));
  const help = vi.fn(async () => ({ text: "Help." }));
  const service = { start, help } as unknown as CommandService;
  return { service, start, help };
}

function commandUpdate(fromId: number, text: string): Update {
  return {
    update_id: 1,
    message: {
      message_id: 1,
      date: Math.floor(Date.now() / 1000),
      chat: { id: fromId, type: "private", first_name: "Test" },
      from: { id: fromId, is_bot: false, first_name: "Test" },
      text,
      entities: [{ type: "bot_command", offset: 0, length: text.length }],
    },
  } as unknown as Update;
}

function callbackUpdate(fromId: number, data: string): Update {
  return {
    update_id: 2,
    callback_query: {
      id: "cb-1",
      from: { id: fromId, is_bot: false, first_name: "Test" },
      chat_instance: "ci",
      data,
      message: {
        message_id: 5,
        date: Math.floor(Date.now() / 1000),
        chat: { id: fromId, type: "private", first_name: "Test" },
      },
    },
  } as unknown as Update;
}

function stubBotTransport(bot: ReturnType<typeof createBot>): { calls: Array<{ method: string; payload: unknown }> } {
  const calls: Array<{ method: string; payload: unknown }> = [];
  bot.api.config.use((_prev, method, payload) => {
    calls.push({ method, payload });
    return Promise.resolve({ ok: true, result: true } as never);
  });
  (bot as unknown as { botInfo: unknown }).botInfo = {
    id: 42,
    is_bot: true,
    first_name: "Test Bot",
    username: "test_bot",
    can_join_groups: true,
    can_read_all_group_messages: false,
    supports_inline_queries: false,
  };
  return { calls };
}

describe("createBot union allowlist semantics", () => {
  it("neither env nor DB restricts — open to everyone", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { service, start } = fakeCommandService();
    const repo = new InMemoryAllowlistRepository();
    const bot = createBot("token", service, undefined, undefined, undefined, {
      envAllowedTelegramUserIds: [],
      source: repo,
    });
    stubBotTransport(bot);

    await bot.handleUpdate(commandUpdate(STRANGER_ID, "/start"));

    expect(start).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it("env-only restricts to the env list", async () => {
    const { service, start } = fakeCommandService();
    const bot = createBot("token", service, undefined, undefined, undefined, {
      envAllowedTelegramUserIds: [String(ENV_ID)],
    });
    const { calls } = stubBotTransport(bot);

    await bot.handleUpdate(commandUpdate(STRANGER_ID, "/start"));
    expect(start).not.toHaveBeenCalled();
    expect((calls.find((c) => c.method === "sendMessage")?.payload as { text: string }).text).toBe(
      ACCESS_REFUSAL_MESSAGE,
    );

    await bot.handleUpdate(commandUpdate(ENV_ID, "/start"));
    expect(start).toHaveBeenCalledTimes(1);
  });

  it("DB-only restricts to the DB rows", async () => {
    const { service, start } = fakeCommandService();
    const repo = new InMemoryAllowlistRepository();
    await repo.addAllowedUser(String(DB_ID));
    const bot = createBot("token", service, undefined, undefined, undefined, {
      envAllowedTelegramUserIds: [],
      source: repo,
    });
    stubBotTransport(bot);

    await bot.handleUpdate(commandUpdate(STRANGER_ID, "/start"));
    expect(start).not.toHaveBeenCalled();

    await bot.handleUpdate(commandUpdate(DB_ID, "/start"));
    expect(start).toHaveBeenCalledTimes(1);
  });

  it("both env and DB form the effective union", async () => {
    const { service, start } = fakeCommandService();
    const repo = new InMemoryAllowlistRepository();
    await repo.addAllowedUser(String(DB_ID));
    const bot = createBot("token", service, undefined, undefined, undefined, {
      envAllowedTelegramUserIds: [String(ENV_ID)],
      source: repo,
    });
    stubBotTransport(bot);

    await bot.handleUpdate(commandUpdate(ENV_ID, "/start"));
    await bot.handleUpdate(commandUpdate(DB_ID, "/start"));
    await bot.handleUpdate(commandUpdate(STRANGER_ID, "/start"));

    expect(start).toHaveBeenCalledTimes(2);
  });
});

describe("createBot allowlist freshness cache", () => {
  it("a DB-added user is allowed after cache expiry using an injectable clock", async () => {
    const { service, start } = fakeCommandService();
    const repo = new InMemoryAllowlistRepository();
    await repo.addAllowedUser(String(ENV_ID));
    let clock = 0;
    const bot = createBot("token", service, undefined, undefined, undefined, {
      envAllowedTelegramUserIds: [String(ENV_ID)],
      source: repo,
      now: () => clock,
      cacheTtlMs: CACHE_TTL_MS,
    });
    stubBotTransport(bot);

    // Prime the cache with the initial snapshot.
    await bot.handleUpdate(commandUpdate(ENV_ID, "/start"));
    expect(start).toHaveBeenCalledTimes(1);

    // A newly added DB user is still blocked before the TTL elapses.
    await repo.addAllowedUser(String(DB_ID));
    clock = CACHE_TTL_MS - 1;
    await bot.handleUpdate(commandUpdate(DB_ID, "/start"));
    expect(start).toHaveBeenCalledTimes(1);

    // After the TTL elapses the new user gains access.
    clock = CACHE_TTL_MS + 1;
    await bot.handleUpdate(commandUpdate(DB_ID, "/start"));
    expect(start).toHaveBeenCalledTimes(2);
  });

  it("keeps env users allowed even when absent from the DB", async () => {
    const { service, start } = fakeCommandService();
    const repo = new InMemoryAllowlistRepository();
    await repo.addAllowedUser(String(DB_ID));
    const bot = createBot("token", service, undefined, undefined, undefined, {
      envAllowedTelegramUserIds: [String(ENV_ID)],
      source: repo,
    });
    stubBotTransport(bot);

    await bot.handleUpdate(commandUpdate(ENV_ID, "/start"));
    expect(start).toHaveBeenCalledTimes(1);
  });

  it("removal from DB revokes access after expiry, but an env user is never revoked", async () => {
    const { service, start } = fakeCommandService();
    const repo = new InMemoryAllowlistRepository();
    await repo.addAllowedUser(String(DB_ID));
    let clock = 0;
    const bot = createBot("token", service, undefined, undefined, undefined, {
      envAllowedTelegramUserIds: [String(ENV_ID)],
      source: repo,
      now: () => clock,
      cacheTtlMs: CACHE_TTL_MS,
    });
    stubBotTransport(bot);

    await bot.handleUpdate(commandUpdate(DB_ID, "/start"));
    expect(start).toHaveBeenCalledTimes(1);

    await repo.removeAllowedUser(String(DB_ID));
    clock = CACHE_TTL_MS + 1;
    await bot.handleUpdate(commandUpdate(DB_ID, "/start"));
    // The removed DB user is now blocked.
    expect(start).toHaveBeenCalledTimes(1);

    // The env user is never revoked.
    await bot.handleUpdate(commandUpdate(ENV_ID, "/start"));
    expect(start).toHaveBeenCalledTimes(2);
  });
});

describe("createBot allowlist fail-safe on DB read error", () => {
  it("keeps the last good snapshot and does not fall open", async () => {
    const { service, start } = fakeCommandService();
    let failing = false;
    const source: AllowlistSource = {
      listAllowedTelegramUserIds: vi.fn(async () => {
        if (failing) {
          throw new Error("db down");
        }
        return [String(DB_ID)];
      }),
    };
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    let clock = 0;
    const bot = createBot("token", service, undefined, undefined, undefined, {
      envAllowedTelegramUserIds: [],
      source,
      now: () => clock,
      cacheTtlMs: CACHE_TTL_MS,
    });
    stubBotTransport(bot);

    // Prime the good snapshot: DB_ID allowed, stranger blocked.
    await bot.handleUpdate(commandUpdate(DB_ID, "/start"));
    expect(start).toHaveBeenCalledTimes(1);

    // The DB read now fails on refresh.
    failing = true;
    clock = CACHE_TTL_MS + 1;

    // Stranger is still blocked (no fall-open).
    await bot.handleUpdate(commandUpdate(STRANGER_ID, "/start"));
    expect(start).toHaveBeenCalledTimes(1);

    // The previously known-good DB user is still allowed.
    await bot.handleUpdate(commandUpdate(DB_ID, "/start"));
    expect(start).toHaveBeenCalledTimes(2);

    consoleError.mockRestore();
  });

  it("does not fall open when the very first DB read fails and no env list exists", async () => {
    const { service, start } = fakeCommandService();
    const source: AllowlistSource = {
      listAllowedTelegramUserIds: vi.fn(async () => {
        throw new Error("db down at boot");
      }),
    };
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const bot = createBot("token", service, undefined, undefined, undefined, {
      envAllowedTelegramUserIds: [],
      source,
    });
    const { calls } = stubBotTransport(bot);

    // No snapshot was ever obtained, so the cache being empty means "unknown",
    // not "unrestricted". Opening up here would grant everyone access during a
    // database outage.
    await bot.handleUpdate(commandUpdate(STRANGER_ID, "/start"));

    expect(start).not.toHaveBeenCalled();
    expect((calls.find((c) => c.method === "sendMessage")?.payload as { text: string }).text).toBe(
      ACCESS_REFUSAL_MESSAGE,
    );
    consoleError.mockRestore();
  });

  it("still allows env break-glass users when the first DB read fails", async () => {
    const { service, start } = fakeCommandService();
    const source: AllowlistSource = {
      listAllowedTelegramUserIds: vi.fn(async () => {
        throw new Error("db down at boot");
      }),
    };
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const bot = createBot("token", service, undefined, undefined, undefined, {
      envAllowedTelegramUserIds: [String(ENV_ID)],
      source,
    });
    stubBotTransport(bot);

    await bot.handleUpdate(commandUpdate(ENV_ID, "/start"));
    expect(start).toHaveBeenCalledTimes(1);

    await bot.handleUpdate(commandUpdate(STRANGER_ID, "/start"));
    expect(start).toHaveBeenCalledTimes(1);

    consoleError.mockRestore();
  });
});

describe("createBot union allowlist preserves blocked-callback guarantees", () => {
  it("a blocked callback is answered with a refusal and no state change", async () => {
    const { service } = fakeCommandService();
    const claimReviewSession = vi.fn(async () => ({ handled: false }));
    const reviewService = { claimReviewSession } as unknown as ReviewService;
    const repo = new InMemoryAllowlistRepository();
    await repo.addAllowedUser(String(DB_ID));
    const bot = createBot("token", service, reviewService, undefined, undefined, {
      envAllowedTelegramUserIds: [String(ENV_ID)],
      source: repo,
    });
    const { calls } = stubBotTransport(bot);

    await bot.handleUpdate(callbackUpdate(STRANGER_ID, "review:reveal:1"));

    expect(claimReviewSession).not.toHaveBeenCalled();
    const answered = calls.find((c) => c.method === "answerCallbackQuery");
    expect((answered?.payload as { text: string }).text).toBe(ACCESS_REFUSAL_MESSAGE);
    expect(calls.some((c) => c.method === "editMessageText")).toBe(false);
    expect(calls.some((c) => c.method === "sendMessage")).toBe(false);
  });
});
