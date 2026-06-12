import { describe, expect, it } from "vitest";
import { handleExposureCallback } from "../../src/exposure/callback-handler.js";
import type { ExposureReviewSource } from "../../src/exposure/prisma-review-source.js";
import type { ReviewService } from "../../src/review/review-service.js";
import type { ReviewActionResult } from "../../src/review/review-types.js";

const sentAt = new Date("2026-06-12T00:00:00.000Z");

describe("handleExposureCallback", () => {
  it("ignores non-exposure callbacks", async () => {
    await expect(
      handleExposureCallback({
        data: "rv:h:review_1:1",
        telegramUserId: "123",
        reviewSource: fakeReviewSource(),
        reviewService: fakeReviewService({}),
      }),
    ).resolves.toEqual({ handled: false });
  });

  it("handles malformed exposure callbacks as stale", async () => {
    await expect(
      handleExposureCallback({
        data: "ex:bad",
        telegramUserId: "123",
        reviewSource: fakeReviewSource(),
        reviewService: fakeReviewService({}),
      }),
    ).resolves.toMatchObject({
      handled: true,
      callbackText: "This notification is stale.",
      action: {
        kind: "edit",
        message: {
          text: expect.stringContaining("next ping"),
        },
      },
    });
  });

  it("starts a review session from batch items", async () => {
    const sourceCalls: unknown[] = [];
    const serviceCalls: unknown[] = [];
    const result = await handleExposureCallback({
      data: "ex:r:batch_1",
      telegramUserId: "123",
      reviewSource: fakeReviewSource({
        getReviewItemsForBatch: async (batchId, limit, telegramUserId) => {
          sourceCalls.push({ batchId, limit, telegramUserId });
          return {
            userId: "user_1",
            items: [
              { id: "vocab_1", term: "word1", meaning: "meaning1" },
              { id: "vocab_2", term: "word2", meaning: "meaning2" },
              { id: "vocab_3", term: "word3", meaning: "meaning3" },
            ],
          };
        },
      }),
      reviewService: fakeReviewService({
        startSession: async (input) => {
          serviceCalls.push(input);
          return questionResult();
        },
      }),
    });

    expect(sourceCalls).toEqual([{ batchId: "batch_1", limit: 3, telegramUserId: "123" }]);
    expect(serviceCalls).toEqual([
      {
        userId: "user_1",
        sourceExposureBatchId: "batch_1",
        requestedCount: 3,
        candidates: [
          { id: "vocab_1", term: "word1", meaning: "meaning1" },
          { id: "vocab_2", term: "word2", meaning: "meaning2" },
          { id: "vocab_3", term: "word3", meaning: "meaning3" },
        ],
      },
    ]);
    expect(result).toMatchObject({
      handled: true,
      callbackText: "Starting a quick review.",
      action: {
        kind: "reply",
        message: {
          text: expect.stringContaining("Quick check 1 / 3"),
        },
      },
    });
  });

  it("acknowledges read-only callbacks without starting review", async () => {
    const serviceCalls: unknown[] = [];
    const result = await handleExposureCallback({
      data: "ex:read:batch_1",
      telegramUserId: "123",
      reviewSource: fakeReviewSource(),
      reviewService: fakeReviewService({
        startSession: async (input) => {
          serviceCalls.push(input);
          return questionResult();
        },
      }),
    });

    expect(serviceCalls).toHaveLength(0);
    expect(result).toMatchObject({
      handled: true,
      callbackText: "Marked as read.",
      action: {
        kind: "edit",
        message: {
          text: expect.stringContaining("Reading-only"),
        },
      },
    });
  });
});

function fakeReviewSource(overrides: Partial<ExposureReviewSource> = {}): ExposureReviewSource {
  return {
    getReviewItemsForBatch: overrides.getReviewItemsForBatch ?? (async () => null),
  };
}

function fakeReviewService(overrides: { startSession?: ReviewService["startSession"] }): ReviewService {
  return {
    startSession: overrides.startSession ?? (async () => questionResult()),
  } as ReviewService;
}

function questionResult(): ReviewActionResult {
  return {
    status: "question",
    question: {
      sessionId: "review_1",
      sequence: 1,
      totalCount: 3,
      item: {
        id: "vocab_1",
        term: "word1",
        meaning: "meaning1",
      },
      hintVisible: false,
      sentAt,
    },
  };
}
