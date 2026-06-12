import { describe, expect, it } from "vitest";
import { handleReviewCallback } from "../../src/review/callback-handler.js";
import type { ReviewService } from "../../src/review/review-service.js";
import type { ReviewActionResult } from "../../src/review/review-types.js";

const sentAt = new Date("2026-06-12T00:00:00.000Z");

describe("handleReviewCallback", () => {
  it("ignores non-review callbacks", async () => {
    await expect(
      handleReviewCallback({
        data: "ex:read:batch_1",
        messageDate: sentAt,
        service: fakeReviewService({}),
      }),
    ).resolves.toEqual({ handled: false });
  });

  it("handles malformed review callbacks as stale", async () => {
    await expect(
      handleReviewCallback({
        data: "rv:a:bad",
        messageDate: sentAt,
        service: fakeReviewService({}),
      }),
    ).resolves.toMatchObject({
      handled: true,
      callbackText: "This review is stale.",
      edit: {
        text: expect.stringContaining("next notification"),
      },
    });
  });

  it("shows hints by editing the review question", async () => {
    const calls: unknown[] = [];
    const result = await handleReviewCallback({
      data: "rv:h:review_1:1",
      messageDate: sentAt,
      service: fakeReviewService({
        showHint: async (input) => {
          calls.push(input);
          return questionResult({ hintVisible: true });
        },
      }),
    });

    expect(calls).toEqual([{ sessionId: "review_1", sequence: 1 }]);
    expect(result).toMatchObject({
      handled: true,
      callbackText: "Next question.",
      edit: {
        text: expect.stringContaining("meaning1"),
      },
    });
  });

  it("rejects review callbacks from a different Telegram user", async () => {
    const calls: unknown[] = [];
    const result = await handleReviewCallback({
      data: "rv:h:review_1:1",
      telegramUserId: "123",
      messageDate: sentAt,
      accessChecker: {
        isSessionOwnedByTelegramUser: async (sessionId, telegramUserId) => {
          calls.push({ sessionId, telegramUserId });
          return false;
        },
      },
      service: fakeReviewService({
        showHint: async () => {
          throw new Error("showHint should not be called");
        },
      }),
    });

    expect(calls).toEqual([{ sessionId: "review_1", telegramUserId: "123" }]);
    expect(result).toMatchObject({
      handled: true,
      callbackText: "This review is stale.",
      edit: {
        text: expect.stringContaining("different Telegram user"),
      },
    });
  });

  it("does not answer when the callback user does not own the session", async () => {
    const answerCalls: unknown[] = [];
    const result = await handleReviewCallback({
      data: "rv:a:review_1:1:known",
      telegramUserId: "123",
      messageDate: sentAt,
      accessChecker: {
        isSessionOwnedByTelegramUser: async () => false,
      },
      service: fakeReviewService({
        answer: async (input) => {
          answerCalls.push(input);
          return questionResult({});
        },
      }),
    });

    expect(answerCalls).toHaveLength(0);
    expect(result).toMatchObject({
      handled: true,
      callbackText: "This review is stale.",
    });
  });

  it("does not abandon when the callback user does not own the session", async () => {
    const abandonCalls: unknown[] = [];
    const result = await handleReviewCallback({
      data: "rv:e:review_1",
      telegramUserId: "123",
      messageDate: sentAt,
      accessChecker: {
        isSessionOwnedByTelegramUser: async () => false,
      },
      service: fakeReviewService({
        abandon: async (input) => {
          abandonCalls.push(input);
          return {
            status: "completed",
            summary: { answeredCount: 0, knownCount: 0, unsureCount: 0, unknownCount: 0, weakCount: 0 },
          };
        },
      }),
    });

    expect(abandonCalls).toHaveLength(0);
    expect(result).toMatchObject({
      handled: true,
      callbackText: "This review is stale.",
    });
  });

  it("records answers using the Telegram message date as questionSentAt", async () => {
    const calls: unknown[] = [];
    const result = await handleReviewCallback({
      data: "rv:a:review_1:1:known",
      messageDate: sentAt,
      service: fakeReviewService({
        answer: async (input) => {
          calls.push(input);
          return questionResult({ sequence: 2 });
        },
      }),
    });

    expect(calls).toEqual([
      {
        sessionId: "review_1",
        sequence: 1,
        result: "known",
        questionSentAt: sentAt,
      },
    ]);
    expect(result).toMatchObject({
      handled: true,
      edit: {
        text: expect.stringContaining("Quick check 2 / 2"),
      },
    });
  });

  it("formats completed summaries", async () => {
    const result = await handleReviewCallback({
      data: "rv:e:review_1",
      messageDate: sentAt,
      service: fakeReviewService({
        abandon: async () => ({
          status: "completed",
          summary: {
            answeredCount: 1,
            knownCount: 1,
            unsureCount: 0,
            unknownCount: 0,
            weakCount: 0,
          },
        }),
      }),
    });

    expect(result).toMatchObject({
      handled: true,
      callbackText: "Review recorded.",
      edit: {
        text: expect.stringContaining("Answered: 1"),
      },
    });
  });

  it("does not record answers when the callback message date is missing", async () => {
    const calls: unknown[] = [];
    const result = await handleReviewCallback({
      data: "rv:a:review_1:1:known",
      messageDate: null,
      service: fakeReviewService({
        answer: async (input) => {
          calls.push(input);
          return questionResult({});
        },
      }),
    });

    expect(calls).toHaveLength(0);
    expect(result).toMatchObject({
      handled: true,
      callbackText: "This review is stale.",
      edit: {
        text: expect.stringContaining("cannot be recorded"),
      },
    });
  });

  it("formats stale messages", async () => {
    const result = await handleReviewCallback({
      data: "rv:a:review_1:1:known",
      messageDate: sentAt,
      service: fakeReviewService({
        answer: async () => ({ status: "stale", message: "This review is no longer active." }),
      }),
    });

    expect(result).toEqual({
      handled: true,
      callbackText: "This review is stale.",
      edit: {
        text: "This review is no longer active.",
      },
    });
  });
});

function fakeReviewService(overrides: {
  showHint?: ReviewService["showHint"];
  answer?: ReviewService["answer"];
  abandon?: ReviewService["abandon"];
}): ReviewService {
  return {
    showHint: overrides.showHint ?? (async () => questionResult({})),
    answer: overrides.answer ?? (async () => questionResult({})),
    abandon:
      overrides.abandon ??
      (async () => ({
        status: "completed",
        summary: {
          answeredCount: 0,
          knownCount: 0,
          unsureCount: 0,
          unknownCount: 0,
          weakCount: 0,
        },
      })),
  } as ReviewService;
}

function questionResult(input: { sequence?: number; hintVisible?: boolean }): ReviewActionResult {
  const sequence = input.sequence ?? 1;
  return {
    status: "question",
    question: {
      sessionId: "review_1",
      sequence,
      totalCount: 2,
      item: {
        id: `vocab_${sequence}`,
        term: `word${sequence}`,
        meaning: `meaning${sequence}`,
      },
      hintVisible: input.hintVisible ?? false,
      sentAt,
    },
  };
}
