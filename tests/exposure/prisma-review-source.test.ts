import type { PrismaClient } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { PrismaExposureReviewSource } from "../../src/exposure/prisma-review-source.js";

describe("PrismaExposureReviewSource", () => {
  it("loads ordered review items from sent batches", async () => {
    const calls: unknown[] = [];
    const source = new PrismaExposureReviewSource(
      fakePrisma({
        exposureBatchFindUnique: async (input) => {
          calls.push(input);
          return {
            id: "batch_1",
            userId: "user_1",
            status: "sent",
            user: { telegramUserId: "123" },
            items: [
              { vocabularyItemId: "vocab_1", termSnapshot: "word1", meaningSnapshot: "meaning1" },
              { vocabularyItemId: "vocab_2", termSnapshot: "word2", meaningSnapshot: "meaning2" },
            ],
          };
        },
      }),
    );

    await expect(source.getReviewItemsForBatch("batch_1", 3, "123")).resolves.toEqual({
      userId: "user_1",
      items: [
        { id: "vocab_1", term: "word1", meaning: "meaning1" },
        { id: "vocab_2", term: "word2", meaning: "meaning2" },
      ],
    });
    expect(calls[0]).toMatchObject({
      where: { id: "batch_1" },
      include: {
        user: true,
        items: {
          orderBy: { sequence: "asc" },
          take: 3,
        },
      },
    });
  });

  it("does not start review from unsent batches", async () => {
    const source = new PrismaExposureReviewSource(
      fakePrisma({
        exposureBatchFindUnique: async () => ({ id: "batch_1", userId: "user_1", status: "scheduled", user: { telegramUserId: "123" }, items: [] }),
      }),
    );

    await expect(source.getReviewItemsForBatch("batch_1", 3, "123")).resolves.toBeNull();
  });

  it("does not expose another user's batch", async () => {
    const source = new PrismaExposureReviewSource(
      fakePrisma({
        exposureBatchFindUnique: async () => ({
          id: "batch_1",
          userId: "user_1",
          status: "sent",
          user: { telegramUserId: "456" },
          items: [{ vocabularyItemId: "vocab_1", termSnapshot: "word1", meaningSnapshot: "meaning1" }],
        }),
      }),
    );

    await expect(source.getReviewItemsForBatch("batch_1", 3, "123")).resolves.toBeNull();
  });
});

function fakePrisma(overrides: { exposureBatchFindUnique?: (input: unknown) => Promise<unknown> }): PrismaClient {
  return {
    exposureBatch: {
      findUnique: overrides.exposureBatchFindUnique ?? (async () => null),
    },
  } as unknown as PrismaClient;
}
