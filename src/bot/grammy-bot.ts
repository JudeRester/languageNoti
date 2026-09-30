import { Bot, type Context } from "grammy";
import type { BotCommand, ReplyKeyboardMarkup } from "grammy/types";
import type { CommandService } from "./command-service.js";
import type { CommandAttemptRepository } from "../admin/command-attempt-repository.js";
import { handleExposureCallback } from "../exposure/callback-handler.js";
import type { ExposureReviewSource } from "../exposure/prisma-review-source.js";
import { handleReviewCallback, type ReviewSessionAccessChecker } from "../review/callback-handler.js";
import type { ReviewService } from "../review/review-service.js";

/** Millisecond lifetime of a cached database allowlist snapshot. */
export const ALLOWLIST_CACHE_TTL_MS = 5000;

/** Retention window for audit rows in telegram_command_attempts: 30 days. */
export const COMMAND_ATTEMPT_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

/** Attempt a prune at most once per this many recordings. */
export const COMMAND_ATTEMPT_PRUNE_EVERY = 500;

/** Attempt a prune at most once per this interval regardless of volume. */
export const COMMAND_ATTEMPT_PRUNE_INTERVAL_MS = 60 * 60 * 1000;

/** Placeholder stored for a non-command message; never its text. */
export const NON_COMMAND_LABEL = "(message)";

/** Maximum stored length of the command word. */
export const COMMAND_MAX_LENGTH = 64;

/** Narrow read port the bot depends on for the database-backed allowlist. */
export type AllowlistSource = {
  listAllowedTelegramUserIds(): Promise<string[]>;
};

export type CreateBotAllowlist = {
  /** Break-glass bootstrap IDs from the environment; always allowed, never stored in the DB. */
  envAllowedTelegramUserIds?: string[];
  /** Database-backed allowlist read port, refreshed behind a short TTL cache. */
  source?: AllowlistSource;
  /** Injectable clock for the freshness cache; defaults to Date.now. */
  now?: () => number;
  /** Cache lifetime override; defaults to ALLOWLIST_CACHE_TTL_MS. */
  cacheTtlMs?: number;
  /**
   * Optional audit sink for command attempts. When present, every message —
   * allowed or refused — is recorded. Recording failures are swallowed so the
   * bot keeps working during a database outage. When omitted, no recording
   * happens and existing call sites are unaffected.
   */
  commandAttempts?: CommandAttemptRepository;
  /** Injectable wall clock for audit timestamps and prune throttling; defaults to () => new Date(). */
  commandAttemptClock?: () => Date;
};

type CreateBotAllowlistArg = string[] | CreateBotAllowlist;

function normalizeAllowlistArg(arg: CreateBotAllowlistArg): CreateBotAllowlist {
  return Array.isArray(arg) ? { envAllowedTelegramUserIds: arg } : arg;
}

/**
 * Effective allowlist = UNION of environment IDs and the database snapshot.
 *
 * - Env IDs are a break-glass bootstrap: always allowed, never stored in or
 *   deletable from the database.
 * - The database snapshot is refreshed behind a short TTL cache so new rows
 *   take effect without a restart.
 * - On a database read error the last known good snapshot is reused; when no
 *   snapshot exists yet it falls back to the env-only list. It never falls
 *   open to everyone while any restriction exists.
 */
export class EffectiveAllowlist {
  private readonly envIds: Set<string>;
  private readonly source?: AllowlistSource;
  private readonly now: () => number;
  private readonly cacheTtlMs: number;
  private cachedDbIds = new Set<string>();
  private hasDbSnapshot = false;
  private cacheExpiresAt = 0;
  private inFlight: Promise<void> | null = null;

  constructor(config: CreateBotAllowlist) {
    this.envIds = new Set(config.envAllowedTelegramUserIds ?? []);
    if (config.source) {
      this.source = config.source;
    }
    this.now = config.now ?? Date.now;
    this.cacheTtlMs = config.cacheTtlMs ?? ALLOWLIST_CACHE_TTL_MS;
  }

  /**
   * Restricted when there is any effective entry: env IDs or a non-empty
   * database snapshot. When both are empty the bot preserves open behavior.
   *
   * A configured database source that has never produced a successful read is
   * also treated as restricted. An empty cache in that state means "unknown",
   * not "no restrictions", so opening up would silently grant access to
   * everyone during a database outage. Recovery is via the env break-glass list.
   */
  private isRestricted(): boolean {
    if (this.source && !this.hasDbSnapshot) {
      return true;
    }
    return this.envIds.size > 0 || this.cachedDbIds.size > 0;
  }

  async isAllowed(telegramUserId: number | undefined): Promise<boolean> {
    await this.refreshIfStale();

    if (!this.isRestricted()) {
      return true;
    }
    if (telegramUserId === undefined) {
      return false;
    }
    const id = String(telegramUserId);
    return this.envIds.has(id) || this.cachedDbIds.has(id);
  }

  private async refreshIfStale(): Promise<void> {
    if (!this.source) {
      return;
    }
    if (this.now() < this.cacheExpiresAt) {
      return;
    }
    if (this.inFlight) {
      await this.inFlight;
      return;
    }
    const source = this.source;
    this.inFlight = (async () => {
      try {
        const ids = await source.listAllowedTelegramUserIds();
        this.cachedDbIds = new Set(ids);
        this.hasDbSnapshot = true;
        this.cacheExpiresAt = this.now() + this.cacheTtlMs;
      } catch (error) {
        // Fail safe: keep the last known good snapshot. If none exists yet the
        // env-only list still applies. Retry on the next call rather than
        // holding a stale expiry, but never fall open while restricted.
        console.error(`Allowlist refresh failed: ${describeError(error)}`);
      } finally {
        this.inFlight = null;
      }
    })();
    await this.inFlight;
  }
}

/**
 * Parse the leading command token from a message text, dropping all arguments
 * to keep vocabulary content and arbitrary user text out of the audit table.
 *
 * - "/add apple - 사과" -> "/add"
 * - "/help@some_bot"    -> "/help"
 * - a non-command or empty message -> NON_COMMAND_LABEL ("(message)")
 *
 * The result is always capped at COMMAND_MAX_LENGTH characters.
 */
export function parseCommandWord(text: string | undefined): string {
  const trimmed = (text ?? "").trim();
  if (!trimmed.startsWith("/")) {
    return NON_COMMAND_LABEL.slice(0, COMMAND_MAX_LENGTH);
  }
  // The first whitespace-delimited token is the command; strip any @bot suffix.
  const firstToken = trimmed.split(/\s+/, 1)[0] ?? "";
  const withoutMention = firstToken.split("@", 1)[0] ?? "";
  const command = withoutMention.length > 0 ? withoutMention : NON_COMMAND_LABEL;
  return command.slice(0, COMMAND_MAX_LENGTH);
}

/**
 * Fire-and-forget audit recorder for command attempts. Every recording is
 * fully isolated: any repository failure is caught and logged, and pruning is
 * throttled so a stranger spamming the bot cannot grow the table without bound
 * and cannot make every message pay a delete.
 */
export class CommandAttemptRecorder {
  private readonly repository: CommandAttemptRepository;
  private readonly clock: () => Date;
  private recordingsSincePrune = 0;
  private lastPruneAt = 0;

  constructor(repository: CommandAttemptRepository, clock: () => Date = () => new Date()) {
    this.repository = repository;
    this.clock = clock;
  }

  /**
   * Record one attempt. Never throws: a database outage must not stop commands
   * from working or stop refusals from being refused.
   */
  async record(input: {
    telegramUserId: string;
    username?: string | undefined;
    firstName?: string | undefined;
    commandText: string | undefined;
    outcome: "allowed" | "refused";
  }): Promise<void> {
    const occurredAt = this.clock();
    try {
      await this.repository.record({
        telegramUserId: input.telegramUserId,
        username: input.username ?? null,
        firstName: input.firstName ?? null,
        command: parseCommandWord(input.commandText),
        outcome: input.outcome,
        occurredAt,
      });
    } catch (error) {
      console.error(`Command attempt recording failed: ${describeError(error)}`);
      return;
    }
    await this.maybePrune(occurredAt);
  }

  /**
   * Attempt a prune only when the recording counter or the time interval
   * threshold is reached — never on every message. Prune failures are swallowed.
   */
  private async maybePrune(now: Date): Promise<void> {
    this.recordingsSincePrune += 1;
    const nowMs = now.getTime();
    if (this.lastPruneAt === 0) {
      // Seed the interval clock on the first recording without deleting yet,
      // unless the count threshold is somehow already met.
      this.lastPruneAt = nowMs;
      if (this.recordingsSincePrune < COMMAND_ATTEMPT_PRUNE_EVERY) {
        return;
      }
    } else {
      const dueByCount = this.recordingsSincePrune >= COMMAND_ATTEMPT_PRUNE_EVERY;
      const dueByTime = nowMs - this.lastPruneAt >= COMMAND_ATTEMPT_PRUNE_INTERVAL_MS;
      if (!dueByCount && !dueByTime) {
        return;
      }
    }
    this.recordingsSincePrune = 0;
    this.lastPruneAt = nowMs;
    try {
      await this.repository.pruneOlderThan(new Date(nowMs - COMMAND_ATTEMPT_RETENTION_MS));
    } catch (error) {
      console.error(`Command attempt prune failed: ${describeError(error)}`);
    }
  }
}

/**
 * The bot command menu shown behind Telegram's "/" menu button. Descriptions
 * are short and user-facing. Registered via setMyCommands on startup.
 */
export const BOT_COMMAND_MENU: readonly BotCommand[] = [
  { command: "start", description: "봇 시작·사용 안내" },
  { command: "today", description: "오늘 학습 현황 보기" },
  { command: "list", description: "활성 단어 목록" },
  { command: "add", description: "단어 추가: /add der Apfel - 사과" },
  { command: "remove", description: "단어 제거: /remove Apfel" },
  { command: "settings", description: "설정 보기·변경" },
  { command: "language", description: "학습 언어 선택" },
  { command: "pause", description: "알림 일시중지" },
  { command: "resume", description: "알림 재개" },
  { command: "help", description: "도움말" },
];

type BotCommandMenuApi = {
  setMyCommands(commands: readonly BotCommand[]): Promise<unknown>;
};

/**
 * Register the menu before polling starts. Menu setup is best-effort: Telegram
 * API downtime should not prevent existing slash commands from working.
 */
export async function registerBotCommandMenu(api: BotCommandMenuApi): Promise<boolean> {
  try {
    await api.setMyCommands(BOT_COMMAND_MENU);
    return true;
  } catch (error) {
    console.error(`setMyCommands failed: ${describeError(error)}`);
    return false;
  }
}

/**
 * A persistent reply keyboard for the argument-free commands. Button text is the
 * literal command, so pressing a button just sends e.g. "/today" and the normal
 * command handler runs. Commands that need arguments (/add, /remove, /settings
 * with a value, /language switch) are still typed.
 */
export const MAIN_REPLY_KEYBOARD: ReplyKeyboardMarkup = {
  keyboard: [
    [{ text: "/today" }, { text: "/list" }],
    [{ text: "/settings" }, { text: "/language" }],
    [{ text: "/pause" }, { text: "/resume" }, { text: "/help" }],
  ],
  resize_keyboard: true,
  is_persistent: true,
};

export function createBot(
  token: string,
  commands: CommandService,
  reviewService?: ReviewService,
  exposureReviewSource?: ExposureReviewSource,
  reviewAccessChecker?: ReviewSessionAccessChecker,
  allowlistArg: CreateBotAllowlistArg = [],
): Bot {
  const bot = new Bot(token);
  const allowlistConfig = normalizeAllowlistArg(allowlistArg);
  const allowlist = new EffectiveAllowlist(allowlistConfig);
  const attemptRecorder = allowlistConfig.commandAttempts
    ? new CommandAttemptRecorder(allowlistConfig.commandAttempts, allowlistConfig.commandAttemptClock ?? (() => new Date()))
    : undefined;

  const envEmpty = (allowlistConfig.envAllowedTelegramUserIds ?? []).length === 0;
  if (envEmpty && !allowlistConfig.source) {
    console.warn(
      "WARNING: ALLOWED_TELEGRAM_USER_IDS is unset — this bot accepts commands from ANY Telegram user. Set ALLOWED_TELEGRAM_USER_IDS to restrict access.",
    );
  }

  bot.catch(async ({ ctx, error }) => {
    console.error(`Telegram update ${ctx.update.update_id} failed: ${describeError(error)}`);
    try {
      await ctx.reply("Sorry, I could not process that command. Please try again.");
    } catch (replyError) {
      console.error(`Telegram error reply failed: ${describeError(replyError)}`);
    }
  });

  // Single reusable access gate applied before any command handler runs, so no
  // command path can forget the check. Refusal happens before any repository call.
  bot.on("message", async (ctx, next) => {
    const allowed = await allowlist.isAllowed(ctx.from?.id);
    if (attemptRecorder && ctx.from) {
      await attemptRecorder.record({
        telegramUserId: String(ctx.from.id),
        username: ctx.from.username,
        firstName: ctx.from.first_name,
        commandText: ctx.message?.text,
        outcome: allowed ? "allowed" : "refused",
      });
    }
    if (allowed) {
      await next();
      return;
    }
    await ctx.reply(ACCESS_REFUSAL_MESSAGE);
  });

  bot.command("start", async (ctx) => {
    await ctx.reply((await commands.start({ profile: profileFromContext(ctx), now: new Date() })).text, {
      reply_markup: MAIN_REPLY_KEYBOARD,
    });
  });

  bot.command("help", async (ctx) => {
    await ctx.reply((await commands.help()).text, { reply_markup: MAIN_REPLY_KEYBOARD });
  });

  bot.command("language", async (ctx) => {
    await ctx.reply(
      (await commands.language({ profile: profileFromContext(ctx), now: new Date() }, ctx.message?.text ?? "")).text,
    );
  });

  bot.command("add", async (ctx) => {
    await ctx.reply((await commands.add({ profile: profileFromContext(ctx), now: new Date() }, ctx.message?.text ?? "")).text);
  });

  bot.command("remove", async (ctx) => {
    await ctx.reply((await commands.remove({ profile: profileFromContext(ctx), now: new Date() }, ctx.message?.text ?? "")).text);
  });

  bot.command("archive", async (ctx) => {
    await ctx.reply((await commands.remove({ profile: profileFromContext(ctx), now: new Date() }, ctx.message?.text ?? "")).text);
  });

  bot.command("list", async (ctx) => {
    await ctx.reply((await commands.list({ profile: profileFromContext(ctx), now: new Date() })).text);
  });

  bot.command("today", async (ctx) => {
    await ctx.reply((await commands.today({ profile: profileFromContext(ctx), now: new Date() })).text);
  });

  bot.command("settings", async (ctx) => {
    await ctx.reply((await commands.settings({ profile: profileFromContext(ctx), now: new Date() }, ctx.message?.text ?? "")).text);
  });

  bot.command("pause", async (ctx) => {
    await ctx.reply((await commands.pause({ profile: profileFromContext(ctx), now: new Date() })).text);
  });

  bot.command("resume", async (ctx) => {
    await ctx.reply((await commands.resume({ profile: profileFromContext(ctx), now: new Date() })).text);
  });

  if (reviewService) {
    bot.on("callback_query:data", async (ctx) => {
      if (!(await allowlist.isAllowed(ctx.from?.id))) {
        // Stop the Telegram spinner but perform no state change.
        await ctx.answerCallbackQuery({ text: ACCESS_REFUSAL_MESSAGE });
        return;
      }

      if (exposureReviewSource) {
        const exposureResult = await handleExposureCallback({
          data: ctx.callbackQuery.data,
          telegramUserId: callbackTelegramUserId(ctx),
          now: () => new Date(),
          reviewSource: exposureReviewSource,
          reviewService,
        });
        if (exposureResult.handled) {
          await answerAndApplyCallbackResult(ctx, exposureResult);
          return;
        }
      }

      const result = await handleReviewCallback({
        data: ctx.callbackQuery.data,
        telegramUserId: callbackTelegramUserId(ctx),
        messageDate: callbackMessageDate(ctx),
        service: reviewService,
        ...(reviewAccessChecker ? { accessChecker: reviewAccessChecker } : {}),
      });
      if (!result.handled) {
        await answerUnhandledCallback(ctx);
        return;
      }

      await answerAndApplyCallbackResult(ctx, result);
    });
  }

  return bot;
}

export const ACCESS_REFUSAL_MESSAGE =
  "Sorry, this is a private bot and your Telegram account is not on its access list.";

export function isTelegramUserAllowed(allowlist: Set<string>, telegramUserId: number | undefined): boolean {
  if (allowlist.size === 0) {
    return true;
  }
  if (telegramUserId === undefined) {
    return false;
  }
  return allowlist.has(String(telegramUserId));
}

function profileFromContext(ctx: Context) {
  const from = ctx.from;
  if (!from) {
    throw new Error("Telegram update does not include a user profile.");
  }

  return {
    telegramUserId: String(from.id),
    ...(from.username ? { username: from.username } : {}),
    ...(from.first_name ? { firstName: from.first_name } : {}),
  };
}

function callbackMessageDate(ctx: Context): Date | null {
  const date = ctx.callbackQuery?.message?.date;
  return typeof date === "number" ? new Date(date * 1000) : null;
}

type CallbackResult =
  | { callbackText: string; edit: { text: string; replyMarkup?: { inline_keyboard: Array<Array<{ text: string; callback_data: string }>> } } }
  | {
      callbackText: string;
      action:
        | { kind: "clear_markup" }
        | {
            kind: "edit" | "edit_only" | "reply";
            message: { text: string; replyMarkup?: { inline_keyboard: Array<Array<{ text: string; callback_data: string }>> } };
          };
    };

export async function answerAndApplyCallbackResult(ctx: Context, result: CallbackResult): Promise<void> {
  if ("action" in result && result.action.kind === "edit_only") {
    try {
      await applyCallbackResult(ctx, result);
    } catch (error) {
      console.error(`Telegram Review card replacement failed: ${describeError(error)}`);
      try {
        await ctx.answerCallbackQuery({ text: "Review could not open. Tap again." });
      } catch (callbackError) {
        console.error(`Telegram Review retry alert failed: ${describeError(callbackError)}`);
      }
      return;
    }
    await ctx.answerCallbackQuery({ text: result.callbackText });
    return;
  }

  await ctx.answerCallbackQuery({ text: result.callbackText });
  await applyCallbackResult(ctx, result);
}

export async function answerUnhandledCallback(ctx: Context): Promise<void> {
  await ctx.answerCallbackQuery();
}

async function applyCallbackResult(ctx: Context, result: CallbackResult): Promise<void> {
  const action = "action" in result ? result.action : { kind: "edit" as const, message: result.edit };
  if (action.kind === "clear_markup") {
    try {
      await ctx.editMessageReplyMarkup({ reply_markup: { inline_keyboard: [] } });
    } catch {
      // A replay may find that the buttons were already removed.
    }
    return;
  }

  if (action.kind === "reply") {
    if (action.message.replyMarkup) {
      await ctx.reply(action.message.text, { reply_markup: action.message.replyMarkup });
      return;
    }
    await ctx.reply(action.message.text);
    return;
  }

  if (action.kind === "edit_only") {
    if (action.message.replyMarkup) {
      await ctx.editMessageText(action.message.text, { reply_markup: action.message.replyMarkup });
      return;
    }
    await ctx.editMessageText(action.message.text);
    return;
  }

  try {
    if (action.message.replyMarkup) {
      await ctx.editMessageText(action.message.text, { reply_markup: action.message.replyMarkup });
      return;
    }
    await ctx.editMessageText(action.message.text);
  } catch {
    await ctx.reply(action.message.text);
  }
}

function callbackTelegramUserId(ctx: Context): string {
  return ctx.from ? String(ctx.from.id) : "";
}

function describeError(error: unknown): string {
  if (error instanceof Error) {
    return `${error.name}: ${error.message}`;
  }
  return String(error);
}
