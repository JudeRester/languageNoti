import type { Update } from "grammy/types";
import { describe, expect, it, vi } from "vitest";
import {
  CommandAttemptRecorder,
  COMMAND_ATTEMPT_PRUNE_EVERY,
  COMMAND_ATTEMPT_RETENTION_MS,
  createBot,
  parseCommandWord,
} from "../../src/bot/grammy-bot.js";
import type { CommandService } from "../../src/bot/command-service.js";
import { InMemoryCommandAttemptRepository } from "../../src/admin/in-memory-command-attempt-repository.js";
import type {
  CommandAttemptInput,
  CommandAttemptRepository,
} from "../../src/admin/command-attempt-repository.js";

const ALLOWED_ID = 111;
const BLOCKED_ID = 999;

function fakeCommandService() {
  const start = vi.fn(async () => ({ text: "Welcome." }));
  const help = vi.fn(async () => ({ text: "Help." }));
  const add = vi.fn(async () => ({ text: "Added." }));
  const service = { start, help, add } as unknown as CommandService;
  return { service, start, help, add };
}

function commandUpdate(fromId: number, text: string): Update {
  return {
    update_id: 1,
    message: {
      message_id: 1,
      date: Math.floor(Date.now() / 1000),
      chat: { id: fromId, type: "private", first_name: "Test" },
      from: { id: fromId, is_bot: false, first_name: "Tester", username: "tester" },
      text,
      entities: text.startsWith("/") ? [{ type: "bot_command", offset: 0, length: text.split(/\s+/, 1)[0]?.length ?? 0 }] : [],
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

describe("parseCommandWord privacy truncation", () => {
  it("keeps only the leading command token and drops arguments", () => {
    expect(parseCommandWord("/add apple - 사과")).toBe("/add");
  });

  it("strips an @bot mention suffix", () => {
    expect(parseCommandWord("/help@some_bot")).toBe("/help");
  });

  it("labels a non-command message as (message)", () => {
    expect(parseCommandWord("hello there")).toBe("(message)");
    expect(parseCommandWord("")).toBe("(message)");
    expect(parseCommandWord(undefined)).toBe("(message)");
  });

  it("caps the stored command at 64 characters", () => {
    const long = `/${"a".repeat(200)}`;
    expect(parseCommandWord(long)).toHaveLength(64);
  });
});

describe("createBot command attempt recording", () => {
  it("records an allowed command with the command word only", async () => {
    const { service, add } = fakeCommandService();
    const repo = new InMemoryCommandAttemptRepository();
    const bot = createBot("token", service, undefined, undefined, undefined, {
      envAllowedTelegramUserIds: [String(ALLOWED_ID)],
      commandAttempts: repo,
    });
    stubBotTransport(bot);

    await bot.handleUpdate(commandUpdate(ALLOWED_ID, "/add apple - 사과"));

    expect(add).toHaveBeenCalledTimes(1);
    const senders = await repo.listRecentSenders(10);
    expect(senders).toHaveLength(1);
    expect(senders[0]).toMatchObject({
      telegramUserId: String(ALLOWED_ID),
      username: "tester",
      firstName: "Tester",
      lastCommand: "/add",
      lastOutcome: "allowed",
      attemptCount: 1,
    });
  });

  it("records /add apple - 사과 as exactly /add and never the arguments", async () => {
    const { service } = fakeCommandService();
    const repo = new InMemoryCommandAttemptRepository();
    const bot = createBot("token", service, undefined, undefined, undefined, {
      envAllowedTelegramUserIds: [String(ALLOWED_ID)],
      commandAttempts: repo,
    });
    stubBotTransport(bot);

    await bot.handleUpdate(commandUpdate(ALLOWED_ID, "/add apple - 사과"));

    const senders = await repo.listRecentSenders(10);
    expect(senders[0]?.lastCommand).toBe("/add");
    expect(senders[0]?.lastCommand).not.toContain("apple");
    expect(senders[0]?.lastCommand).not.toContain("사과");
  });

  it("records a plain non-command message as (message)", async () => {
    const { service } = fakeCommandService();
    const repo = new InMemoryCommandAttemptRepository();
    const bot = createBot("token", service, undefined, undefined, undefined, {
      envAllowedTelegramUserIds: [String(ALLOWED_ID)],
      commandAttempts: repo,
    });
    stubBotTransport(bot);

    await bot.handleUpdate(commandUpdate(ALLOWED_ID, "just some free text"));

    const senders = await repo.listRecentSenders(10);
    expect(senders[0]?.lastCommand).toBe("(message)");
  });

  it("records a refused user as refused AND never calls the command service", async () => {
    const { service, start } = fakeCommandService();
    const repo = new InMemoryCommandAttemptRepository();
    const bot = createBot("token", service, undefined, undefined, undefined, {
      envAllowedTelegramUserIds: [String(ALLOWED_ID)],
      commandAttempts: repo,
    });
    const { calls } = stubBotTransport(bot);

    await bot.handleUpdate(commandUpdate(BLOCKED_ID, "/start"));

    // The command service is never invoked for a refused user...
    expect(start).not.toHaveBeenCalled();
    // ...yet the deliberate audit row IS written (audit rows are not user data).
    const senders = await repo.listRecentSenders(10);
    expect(senders).toHaveLength(1);
    expect(senders[0]).toMatchObject({
      telegramUserId: String(BLOCKED_ID),
      lastCommand: "/start",
      lastOutcome: "refused",
    });
    expect(calls.some((c) => c.method === "sendMessage")).toBe(true);
  });

  it("a repository failure does not prevent an allowed command from running", async () => {
    const { service, start } = fakeCommandService();
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const failing: CommandAttemptRepository = {
      record: vi.fn(async () => {
        throw new Error("db down");
      }),
      listRecentSenders: vi.fn(async () => []),
      pruneOlderThan: vi.fn(async () => 0),
    };
    const bot = createBot("token", service, undefined, undefined, undefined, {
      envAllowedTelegramUserIds: [String(ALLOWED_ID)],
      commandAttempts: failing,
    });
    stubBotTransport(bot);

    await bot.handleUpdate(commandUpdate(ALLOWED_ID, "/start"));

    expect(start).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it("a repository failure does not prevent a refusal", async () => {
    const { service, start } = fakeCommandService();
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const failing: CommandAttemptRepository = {
      record: vi.fn(async () => {
        throw new Error("db down");
      }),
      listRecentSenders: vi.fn(async () => []),
      pruneOlderThan: vi.fn(async () => 0),
    };
    const bot = createBot("token", service, undefined, undefined, undefined, {
      envAllowedTelegramUserIds: [String(ALLOWED_ID)],
      commandAttempts: failing,
    });
    const { calls } = stubBotTransport(bot);

    await bot.handleUpdate(commandUpdate(BLOCKED_ID, "/start"));

    expect(start).not.toHaveBeenCalled();
    const sent = calls.find((c) => c.method === "sendMessage");
    expect(sent).toBeDefined();
    error.mockRestore();
  });
});

describe("CommandAttemptRecorder prune throttling", () => {
  function spyRepository() {
    const recorded: CommandAttemptInput[] = [];
    const pruneCutoffs: Date[] = [];
    const repo: CommandAttemptRepository = {
      record: vi.fn(async (attempt: CommandAttemptInput) => {
        recorded.push(attempt);
      }),
      listRecentSenders: vi.fn(async () => []),
      pruneOlderThan: vi.fn(async (cutoff: Date) => {
        pruneCutoffs.push(cutoff);
        return 0;
      }),
    };
    return { repo, recorded, pruneCutoffs };
  }

  it("does not attempt a prune on every recording", async () => {
    const { repo, pruneCutoffs } = spyRepository();
    let clock = 1_000_000;
    const recorder = new CommandAttemptRecorder(repo, () => new Date(clock));

    // A handful of recordings within a short window must not trigger a prune.
    for (let i = 0; i < 5; i += 1) {
      clock += 1000;
      await recorder.record({ telegramUserId: "A", commandText: "/help", outcome: "allowed" });
    }

    expect(repo.record).toHaveBeenCalledTimes(5);
    expect(pruneCutoffs).toHaveLength(0);
  });

  it("prunes once the count threshold is reached, using the 30-day retention window", async () => {
    const { repo, pruneCutoffs } = spyRepository();
    const now = 10_000_000_000;
    const recorder = new CommandAttemptRecorder(repo, () => new Date(now));

    for (let i = 0; i < COMMAND_ATTEMPT_PRUNE_EVERY; i += 1) {
      await recorder.record({ telegramUserId: "A", commandText: "/help", outcome: "allowed" });
    }

    expect(pruneCutoffs).toHaveLength(1);
    expect(pruneCutoffs[0]?.getTime()).toBe(now - COMMAND_ATTEMPT_RETENTION_MS);
  });

  it("swallows a prune failure", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const repo: CommandAttemptRepository = {
      record: vi.fn(async () => undefined),
      listRecentSenders: vi.fn(async () => []),
      pruneOlderThan: vi.fn(async () => {
        throw new Error("prune failed");
      }),
    };
    const recorder = new CommandAttemptRecorder(repo, () => new Date(5_000_000_000));

    await expect(
      (async () => {
        for (let i = 0; i < COMMAND_ATTEMPT_PRUNE_EVERY; i += 1) {
          await recorder.record({ telegramUserId: "A", commandText: "/help", outcome: "allowed" });
        }
      })(),
    ).resolves.toBeUndefined();
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });
});
