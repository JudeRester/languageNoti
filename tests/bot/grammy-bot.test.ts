import type { Context } from "grammy";
import { describe, expect, it, vi } from "vitest";
import { answerAndApplyCallbackResult, answerUnhandledCallback } from "../../src/bot/grammy-bot.js";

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
