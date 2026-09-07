import { Bot, type Context } from "grammy";
import type { CommandService } from "./command-service.js";
import { handleExposureCallback } from "../exposure/callback-handler.js";
import type { ExposureReviewSource } from "../exposure/prisma-review-source.js";
import { handleReviewCallback, type ReviewSessionAccessChecker } from "../review/callback-handler.js";
import type { ReviewService } from "../review/review-service.js";

export function createBot(
  token: string,
  commands: CommandService,
  reviewService?: ReviewService,
  exposureReviewSource?: ExposureReviewSource,
  reviewAccessChecker?: ReviewSessionAccessChecker,
): Bot {
  const bot = new Bot(token);

  bot.catch(async ({ ctx, error }) => {
    console.error(`Telegram update ${ctx.update.update_id} failed: ${describeError(error)}`);
    try {
      await ctx.reply("Sorry, I could not process that command. Please try again.");
    } catch (replyError) {
      console.error(`Telegram error reply failed: ${describeError(replyError)}`);
    }
  });

  bot.command("start", async (ctx) => {
    await ctx.reply((await commands.start({ profile: profileFromContext(ctx), now: new Date() })).text);
  });

  bot.command("help", async (ctx) => {
    await ctx.reply((await commands.help()).text);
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
