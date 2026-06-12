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
      callbackText: "이미 끝난 확인이에요.",
      edit: {
        text: expect.stringContaining("다음 알림"),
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
      callbackText: "이어갈게요.",
      edit: {
        text: expect.stringContaining("meaning1"),
      },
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
        text: expect.stringContaining("가볍게 확인 2 / 2"),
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
      callbackText: "기록했어요.",
      edit: {
        text: expect.stringContaining("확인한 단어: 1개"),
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
      callbackText: "이미 끝난 확인이에요.",
      edit: {
        text: expect.stringContaining("다음 알림"),
      },
    });
  });

  it("formats stale messages", async () => {
    const result = await handleReviewCallback({
      data: "rv:a:review_1:1:known",
      messageDate: sentAt,
      service: fakeReviewService({
        answer: async () => ({ status: "stale", message: "이 확인은 이미 끝났어요." }),
      }),
    });

    expect(result).toEqual({
      handled: true,
      callbackText: "이미 끝난 확인이에요.",
      edit: {
        text: "이 확인은 이미 끝났어요.",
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
