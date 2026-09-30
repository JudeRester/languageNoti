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
            user: { telegramUserId: "123", settings: { reviewCount: 5 } },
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
      reviewCount: 5,
      items: [
        { id: "vocab_1", term: "word1", meaning: "meaning1" },
        { id: "vocab_2", term: "word2", meaning: "meaning2" },
      ],
    });
    expect(calls[0]).toMatchObject({
      where: { id: "batch_1" },
      include: {
        user: { include: { settings: true } },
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

  it("marks unopened sent batch events as opened for the owner", async () => {
    const calls: unknown[] = [];
    const openedAt = new Date("2026-06-12T00:05:00.000Z");
    const source = new PrismaExposureReviewSource(
      fakePrisma({
        exposureBatchFindUnique: async (input) => {
          calls.push({ kind: "findUnique", input });
          return {
            id: "batch_1",
            userId: "user_1",
            status: "sent",
            user: { telegramUserId: "123" },
          };
        },
        exposureEventUpdateMany: async (input) => {
          calls.push({ kind: "updateMany", input });
          return { count: 2 };
        },
      }),
    );

    await expect(source.markBatchOpened("batch_1", "123", openedAt)).resolves.toBe(true);
    expect(calls).toMatchObject([
      {
        kind: "findUnique",
        input: {
          where: { id: "batch_1" },
          include: { user: true },
        },
      },
      {
        kind: "updateMany",
        input: {
          where: {
            batchId: "batch_1",
            openedAt: null,
          },
          data: {
            openedAt,
          },
        },
      },
    ]);
  });

  it("does not mark read for unsent batches", async () => {
    const updateCalls: unknown[] = [];
    const source = new PrismaExposureReviewSource(
      fakePrisma({
        exposureBatchFindUnique: async () => ({
          id: "batch_1",
          userId: "user_1",
          status: "scheduled",
          user: { telegramUserId: "123" },
        }),
        exposureEventUpdateMany: async (input) => {
          updateCalls.push(input);
          return { count: 1 };
        },
      }),
    );

    await expect(source.markBatchOpened("batch_1", "123", new Date("2026-06-12T00:05:00.000Z"))).resolves.toBe(false);
    expect(updateCalls).toHaveLength(0);
  });

  it("does not mark read for another user's batch", async () => {
    const updateCalls: unknown[] = [];
    const source = new PrismaExposureReviewSource(
      fakePrisma({
        exposureBatchFindUnique: async () => ({
          id: "batch_1",
          userId: "user_1",
          status: "sent",
          user: { telegramUserId: "456" },
        }),
        exposureEventUpdateMany: async (input) => {
          updateCalls.push(input);
          return { count: 1 };
        },
      }),
    );

    await expect(source.markBatchOpened("batch_1", "123", new Date("2026-06-12T00:05:00.000Z"))).resolves.toBe(false);
    expect(updateCalls).toHaveLength(0);
  });
});

function fakePrisma(overrides: {
  exposureBatchFindUnique?: (input: unknown) => Promise<unknown>;
  exposureEventUpdateMany?: (input: unknown) => Promise<{ count: number }>;
}): PrismaClient {
  const prisma = {
    $transaction: async (fn: (tx: PrismaClient) => Promise<unknown>) => fn(prisma as unknown as PrismaClient),
    exposureBatch: {
      findUnique: overrides.exposureBatchFindUnique ?? (async () => null),
    },
    exposureEvent: {
      updateMany: overrides.exposureEventUpdateMany ?? (async () => ({ count: 0 })),
    },
  };

  return prisma as unknown as PrismaClient;
}
