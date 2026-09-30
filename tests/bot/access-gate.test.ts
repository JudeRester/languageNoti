import type { Update } from "grammy/types";
import { describe, expect, it, vi } from "vitest";
import { ACCESS_REFUSAL_MESSAGE, createBot, isTelegramUserAllowed } from "../../src/bot/grammy-bot.js";
import type { CommandService } from "../../src/bot/command-service.js";
import type { ReviewService } from "../../src/review/review-service.js";

const ALLOWED_ID = 111;
const BLOCKED_ID = 999;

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

// Intercept outgoing Telegram API calls so no network is required.
function stubBotTransport(bot: ReturnType<typeof createBot>): { calls: Array<{ method: string; payload: unknown }> } {
  const calls: Array<{ method: string; payload: unknown }> = [];
  bot.api.config.use((_prev, method, payload) => {
    calls.push({ method, payload });
    return Promise.resolve({ ok: true, result: true } as never);
  });
  // Provide a bot identity so grammy's command filtering does not need getMe.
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

describe("isTelegramUserAllowed", () => {
  it("allows anyone when the allowlist is empty", () => {
    expect(isTelegramUserAllowed(new Set<string>(), 123)).toBe(true);
    expect(isTelegramUserAllowed(new Set<string>(), undefined)).toBe(true);
  });

  it("allows only listed IDs when the allowlist is non-empty", () => {
    const allowlist = new Set(["111"]);
    expect(isTelegramUserAllowed(allowlist, 111)).toBe(true);
    expect(isTelegramUserAllowed(allowlist, 999)).toBe(false);
    expect(isTelegramUserAllowed(allowlist, undefined)).toBe(false);
  });
});

describe("createBot access gate for commands", () => {
  it("allows a listed user to reach the command handler", async () => {
    const { service, start } = fakeCommandService();
    const bot = createBot("token", service, undefined, undefined, undefined, [String(ALLOWED_ID)]);
    const { calls } = stubBotTransport(bot);
    await bot.handleUpdate(commandUpdate(ALLOWED_ID, "/start"));

    expect(start).toHaveBeenCalledTimes(1);
    const sent = calls.find((c) => c.method === "sendMessage");
    expect((sent?.payload as { text: string }).text).toBe("Welcome.");
  });

  it("refuses a blocked user and never calls the command service", async () => {
    const { service, start } = fakeCommandService();
    const bot = createBot("token", service, undefined, undefined, undefined, [String(ALLOWED_ID)]);
    const { calls } = stubBotTransport(bot);
    await bot.handleUpdate(commandUpdate(BLOCKED_ID, "/start"));

    expect(start).not.toHaveBeenCalled();
    const sent = calls.find((c) => c.method === "sendMessage");
    expect((sent?.payload as { text: string }).text).toBe(ACCESS_REFUSAL_MESSAGE);
  });

  it("preserves open behavior when the allowlist is empty", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const { service, start } = fakeCommandService();
    const bot = createBot("token", service, undefined, undefined, undefined, []);
    stubBotTransport(bot);
    await bot.handleUpdate(commandUpdate(BLOCKED_ID, "/start"));

    expect(start).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain("ALLOWED_TELEGRAM_USER_IDS");
    warn.mockRestore();
  });
});

describe("createBot access gate for callbacks", () => {
  it("answers a blocked callback but changes no state", async () => {
    const { service } = fakeCommandService();
    const claimReviewSession = vi.fn(async () => ({ handled: false }));
    const reviewService = { claimReviewSession } as unknown as ReviewService;
    const bot = createBot("token", service, reviewService, undefined, undefined, [String(ALLOWED_ID)]);
    const { calls } = stubBotTransport(bot);

    await bot.handleUpdate(callbackUpdate(BLOCKED_ID, "review:reveal:1"));

    // The spinner is stopped with a refusal, and no review service call is made.
    expect(claimReviewSession).not.toHaveBeenCalled();
    const answered = calls.find((c) => c.method === "answerCallbackQuery");
    expect(answered).toBeDefined();
    expect((answered?.payload as { text: string }).text).toBe(ACCESS_REFUSAL_MESSAGE);
    expect(calls.some((c) => c.method === "editMessageText")).toBe(false);
    expect(calls.some((c) => c.method === "sendMessage")).toBe(false);
  });
});
