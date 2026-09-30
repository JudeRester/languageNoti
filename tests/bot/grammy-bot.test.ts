import type { Context } from "grammy";
import { describe, expect, it, vi } from "vitest";
import {
  answerAndApplyCallbackResult,
  answerUnhandledCallback,
  BOT_COMMAND_MENU,
  MAIN_REPLY_KEYBOARD,
  registerBotCommandMenu,
} from "../../src/bot/grammy-bot.js";

describe("bot command menu and keyboard", () => {
  it("exposes a command menu with valid names and descriptions", () => {
    expect(BOT_COMMAND_MENU.length).toBeGreaterThan(0);
    for (const entry of BOT_COMMAND_MENU) {
      // Telegram command names: lowercase letters/digits/underscore, no slash.
      expect(entry.command).toMatch(/^[a-z0-9_]+$/);
      expect(entry.description.length).toBeGreaterThan(0);
      expect(entry.description.length).toBeLessThanOrEqual(256);
    }
    const names = BOT_COMMAND_MENU.map((e) => e.command);
    expect(names).toEqual([
      "start",
      "today",
      "list",
      "add",
      "remove",
      "settings",
      "language",
      "pause",
      "resume",
      "help",
    ]);
  });

  it("registers the command menu through Telegram setMyCommands", async () => {
    const setMyCommands = vi.fn(async () => true);

    await expect(registerBotCommandMenu({ setMyCommands })).resolves.toBe(true);

    expect(setMyCommands).toHaveBeenCalledTimes(1);
    expect(setMyCommands).toHaveBeenCalledWith(BOT_COMMAND_MENU);
  });

  it("contains a Telegram menu registration failure so polling can continue", async () => {
    const setMyCommands = vi.fn(async () => {
      throw new Error("Telegram unavailable");
    });
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(registerBotCommandMenu({ setMyCommands })).resolves.toBe(false);

    expect(consoleError).toHaveBeenCalledWith("setMyCommands failed: Error: Telegram unavailable");
    consoleError.mockRestore();
  });

  it("provides a persistent reply keyboard of argument-free commands", () => {
    expect(MAIN_REPLY_KEYBOARD.is_persistent).toBe(true);
    expect(MAIN_REPLY_KEYBOARD.resize_keyboard).toBe(true);
    const buttons = MAIN_REPLY_KEYBOARD.keyboard.flat().map((b) => (b as { text: string }).text);
    // Every keyboard button is a bare slash command (no arguments needed).
    for (const text of buttons) {
      expect(text).toMatch(/^\/[a-z]+$/);
    }
    expect(buttons).toContain("/today");
    expect(buttons).toContain("/settings");
  });
});

describe("answerAndApplyCallbackResult", () => {
  it("keeps the message text and removes only buttons for a read-only exposure", async () => {
    const answerCallbackQuery = vi.fn(async () => undefined);
    const editMessageReplyMarkup = vi.fn(async () => undefined);
    const editMessageText = vi.fn(async () => undefined);
    const reply = vi.fn(async () => undefined);
    const ctx = {
      answerCallbackQuery,
      editMessageReplyMarkup,
      editMessageText,
      reply,
    } as unknown as Context;

    await answerAndApplyCallbackResult(ctx, {
      callbackText: "읽음으로 기록했어요.",
      action: { kind: "clear_markup" },
    });

    expect(answerCallbackQuery).toHaveBeenCalledWith({ text: "읽음으로 기록했어요." });
    expect(editMessageReplyMarkup).toHaveBeenCalledWith({ reply_markup: { inline_keyboard: [] } });
    expect(editMessageText).not.toHaveBeenCalled();
    expect(reply).not.toHaveBeenCalled();
  });

  it("acknowledges a handled review callback exactly once before editing", async () => {
    const answerCallbackQuery = vi.fn(async () => undefined);
    const editMessageText = vi.fn(async () => undefined);
    const ctx = {
      answerCallbackQuery,
      editMessageText,
    } as unknown as Context;

    await answerAndApplyCallbackResult(ctx, {
      callbackText: "Recall recorded.",
      edit: { text: "Meaning revealed." },
    });

    expect(answerCallbackQuery).toHaveBeenCalledTimes(1);
    expect(answerCallbackQuery).toHaveBeenCalledWith({ text: "Recall recorded." });
    expect(editMessageText).toHaveBeenCalledTimes(1);
    expect(editMessageText).toHaveBeenCalledWith("Meaning revealed.");
    expect(answerCallbackQuery.mock.invocationCallOrder[0]).toBeLessThan(editMessageText.mock.invocationCallOrder[0] ?? 0);
  });

  it("contains edit-only failure and offers safe retry without sending a reply", async () => {
    const answerCallbackQuery = vi.fn(async () => undefined);
    const editMessageText = vi.fn(async () => { throw new Error("edit failed"); });
    const reply = vi.fn(async () => undefined);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const ctx = { answerCallbackQuery, editMessageText, reply } as unknown as Context;

    await answerAndApplyCallbackResult(ctx, {
      callbackText: "Starting a quick review.",
      action: { kind: "edit_only", message: { text: "Quick check 1 / 3" } },
    });

    expect(answerCallbackQuery).toHaveBeenCalledTimes(1);
    expect(answerCallbackQuery).toHaveBeenCalledWith({ text: "Review could not open. Tap again." });
    expect(editMessageText).toHaveBeenCalledTimes(1);
    expect(reply).not.toHaveBeenCalled();
    expect(consoleError).toHaveBeenCalledTimes(1);
    consoleError.mockRestore();
  });
});

describe("answerUnhandledCallback", () => {
  it("acknowledges an unhandled callback exactly once without editing", async () => {
    const answerCallbackQuery = vi.fn(async () => undefined);
    const editMessageText = vi.fn(async () => undefined);
    const editMessageReplyMarkup = vi.fn(async () => undefined);
    const reply = vi.fn(async () => undefined);
    const ctx = {
      answerCallbackQuery,
      editMessageText,
      editMessageReplyMarkup,
      reply,
    } as unknown as Context;

    await answerUnhandledCallback(ctx);

    expect(answerCallbackQuery).toHaveBeenCalledTimes(1);
    expect(answerCallbackQuery).toHaveBeenCalledWith();
    expect(editMessageText).not.toHaveBeenCalled();
    expect(editMessageReplyMarkup).not.toHaveBeenCalled();
    expect(reply).not.toHaveBeenCalled();
  });
});
