import { Bot, type Context } from "grammy";
import type { CommandService } from "./command-service.js";

export function createBot(token: string, commands: CommandService): Bot {
  const bot = new Bot(token);

  bot.command("start", async (ctx) => {
    await ctx.reply((await commands.start({ profile: profileFromContext(ctx), now: new Date() })).text);
  });

  bot.command("help", async (ctx) => {
    await ctx.reply((await commands.help()).text);
  });

  bot.command("add", async (ctx) => {
    await ctx.reply((await commands.add({ profile: profileFromContext(ctx), now: new Date() }, ctx.message?.text ?? "")).text);
  });

  bot.command("list", async (ctx) => {
    await ctx.reply((await commands.list({ profile: profileFromContext(ctx), now: new Date() })).text);
  });

  bot.command("today", async (ctx) => {
    await ctx.reply((await commands.today({ profile: profileFromContext(ctx), now: new Date() })).text);
  });

  bot.command("pause", async (ctx) => {
    await ctx.reply((await commands.pause({ profile: profileFromContext(ctx), now: new Date() })).text);
  });

  bot.command("resume", async (ctx) => {
    await ctx.reply((await commands.resume({ profile: profileFromContext(ctx), now: new Date() })).text);
  });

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
