import type { PrismaClient } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { PrismaReviewRepository } from "../../src/review/prisma-review-repository.js";

const now = new Date("2026-06-12T00:00:00.000Z");
const expiresAt = new Date("2026-06-12T00:30:00.000Z");

describe("PrismaReviewRepository", () => {
  it("creates active sessions with ordered item snapshots", async () => {
    const createCalls: unknown[] = [];
    const repository = new PrismaReviewRepository(
      fakePrisma({
        reviewSessionCreate: async (input) => {
          createCalls.push(input);
          return makeSession();
        },
      }),
    );

    const session = await repository.createSession({
      userId: "user_1",
      sourceExposureBatchId: "batch_1",
      items: [
        { id: "vocab_1", term: "word1", meaning: "meaning1" },
        { id: "vocab_2", term: "word2", meaning: "meaning2" },
      ],
      now,
      expiresAt,
    });

    expect(createCalls[0]).toMatchObject({
      data: {
        userId: "user_1",
        sourceExposureBatchId: "batch_1",
        startedAt: now,
        status: "active",
        itemCount: 2,
        currentSequence: 1,
        expiresAt,
        lastInteractionAt: now,
        items: {
          create: [
            { userId: "user_1", vocabularyItemId: "vocab_1", sequence: 1, termSnapshot: "word1", meaningSnapshot: "meaning1" },
            { userId: "user_1", vocabularyItemId: "vocab_2", sequence: 2, termSnapshot: "word2", meaningSnapshot: "meaning2" },
          ],
        },
      },
      include: {
        items: {
          orderBy: { sequence: "asc" },
        },
      },
    });
    expect(session.items).toEqual([
      { id: "vocab_1", term: "word1", meaning: "meaning1" },
      { id: "vocab_2", term: "word2", meaning: "meaning2" },
    ]);
    expect(session.sourceExposureBatchId).toBe("batch_1");
  });

  it("hydrates sessions with ordered items", async () => {
    const findUniqueCalls: unknown[] = [];
    const repository = new PrismaReviewRepository(
      fakePrisma({
        reviewSessionFindUnique: async (input) => {
          findUniqueCalls.push(input);
          return makeSession();
        },
      }),
    );

    const session = await repository.getSession("review_1");

    expect(findUniqueCalls[0]).toMatchObject({
      where: { id: "review_1" },
      include: { items: { orderBy: { sequence: "asc" } } },
    });
    expect(session?.currentSequence).toBe(1);
  });

  it("finds sessions by source exposure batch", async () => {
    const calls: unknown[] = [];
    const repository = new PrismaReviewRepository(
      fakePrisma({
        reviewSessionFindFirst: async (input) => {
          calls.push(input);
          return makeSession({ sourceExposureBatchId: "batch_1" });
        },
      }),
    );

    await expect(repository.findSessionBySourceExposureBatch("batch_1")).resolves.toMatchObject({
      id: "review_1",
      sourceExposureBatchId: "batch_1",
    });
    expect(calls[0]).toMatchObject({
      where: {
        sourceExposureBatchId: "batch_1",
      },
      include: { items: { orderBy: { sequence: "asc" } } },
    });
  });

  it("checks review session ownership by Telegram user id", async () => {
    const calls: unknown[] = [];
    const repository = new PrismaReviewRepository(
      fakePrisma({
        reviewSessionFindFirst: async (input) => {
          calls.push(input);
          return { id: "review_1" };
        },
      }),
    );

    await expect(repository.isSessionOwnedByTelegramUser("review_1", "123")).resolves.toBe(true);
    expect(calls[0]).toMatchObject({
      where: {
        id: "review_1",
        user: {
          telegramUserId: "123",
        },
      },
      select: { id: true },
    });
  });

  it("marks hints only for active current sequence and preserves first interaction with a null guard", async () => {
    const sessionUpdates: unknown[] = [];
    const itemUpdates: unknown[] = [];
    const repository = new PrismaReviewRepository(
      fakePrisma({
        reviewSessionUpdateMany: async (input) => {
          sessionUpdates.push(input);
          return { count: 1 };
        },
        reviewSessionItemUpdateMany: async (input) => {
          itemUpdates.push(input);
          return { count: 1 };
        },
      }),
    );

    await expect(repository.markHintUsed("review_1", 1, now)).resolves.toBe(true);

    expect(sessionUpdates[0]).toMatchObject({
      where: { id: "review_1", status: "active", currentSequence: 1 },
      data: { lastInteractionAt: now },
    });
    expect(itemUpdates[0]).toMatchObject({
      where: { reviewSessionId: "review_1", sequence: 1 },
      data: { hintUsed: true },
    });
    expect(itemUpdates[1]).toMatchObject({
      where: { reviewSessionId: "review_1", sequence: 1, firstInteractionAt: null },
      data: { firstInteractionAt: now },
    });
  });

  it("returns stale when saving an answer for a non-current session", async () => {
    const answerCreates: unknown[] = [];
    const repository = new PrismaReviewRepository(
      fakePrisma({
        reviewSessionFindFirst: async () => null,
        reviewAnswerCreate: async (input) => {
          answerCreates.push(input);
          return makeAnswer();
        },
      }),
    );

    await expect(repository.saveAnswer(makeSaveAnswerInput())).resolves.toBe("stale");
    expect(answerCreates).toHaveLength(0);
  });

  it("creates answers and updates session item, session, and vocabulary state", async () => {
    const calls: Record<string, unknown[]> = {
      answerCreate: [],
      itemUpdateMany: [],
      sessionUpdate: [],
      vocabularyUpdate: [],
    };
    const repository = new PrismaReviewRepository(
      fakePrisma({
        reviewSessionFindFirst: async () => makeSession({ items: [makeSessionItem()] }),
        reviewSessionItemUpdateMany: async (input) => {
          calls.itemUpdateMany.push(input);
          return { count: 1 };
        },
        reviewAnswerCreate: async (input) => {
          calls.answerCreate.push(input);
          return makeAnswer();
        },
        reviewSessionUpdate: async (input) => {
          calls.sessionUpdate.push(input);
          return {};
        },
        vocabularyItemUpdate: async (input) => {
          calls.vocabularyUpdate.push(input);
          return {};
        },
      }),
    );

    await expect(repository.saveAnswer(makeSaveAnswerInput())).resolves.toMatchObject({
      sessionId: "review_1",
      vocabularyItemId: "vocab_1",
      sequence: 1,
      result: "unsure",
    });

    expect(calls.answerCreate[0]).toMatchObject({
      data: {
        reviewSessionId: "review_1",
        vocabularyItemId: "vocab_1",
        sequence: 1,
        result: "unsure",
        responseTimeMs: 5000,
        hintUsed: true,
        answeredAt: now,
      },
    });
    expect(calls.itemUpdateMany[1]).toMatchObject({
      where: { reviewSessionId: "review_1", sequence: 1, firstInteractionAt: null },
      data: { firstInteractionAt: now },
    });
    expect(calls.vocabularyUpdate[0]).toMatchObject({
      where: { id: "vocab_1" },
      data: {
        lastReviewedAt: now,
        reviewCount: { increment: 1 },
        mistakeCount: { increment: 1 },
      },
    });
  });

  it("returns duplicate only when a P2002 answer already exists", async () => {
    const repository = new PrismaReviewRepository(
      fakePrisma({
        reviewSessionFindFirst: async () => makeSession({ items: [makeSessionItem()] }),
        reviewAnswerCreate: async () => {
          throw { code: "P2002" };
        },
        reviewAnswerFindUnique: async () => ({ id: "answer_1" }),
      }),
    );

    await expect(repository.saveAnswer(makeSaveAnswerInput())).resolves.toBe("duplicate");
  });

  it("updates terminal session statuses only from active sessions", async () => {
    const updates: unknown[] = [];
    const repository = new PrismaReviewRepository(
      fakePrisma({
        reviewSessionUpdateMany: async (input) => {
          updates.push(input);
          return { count: 1 };
        },
      }),
    );

    await expect(repository.completeSession("review_1", now)).resolves.toBe(true);
    await expect(repository.setSessionStatus("review_2", "abandoned", now)).resolves.toBe(true);

    expect(updates[0]).toMatchObject({
      where: { id: "review_1", status: "active" },
      data: { status: "completed", endedAt: now, lastInteractionAt: now },
    });
    expect(updates[1]).toMatchObject({
      where: { id: "review_2", status: "active" },
      data: { status: "abandoned", endedAt: now, lastInteractionAt: now },
    });
  });

  it("lists answers ordered by sequence", async () => {
    const findManyCalls: unknown[] = [];
    const repository = new PrismaReviewRepository(
      fakePrisma({
        reviewAnswerFindMany: async (input) => {
          findManyCalls.push(input);
          return [makeAnswer()];
        },
      }),
    );

    await expect(repository.listAnswers("review_1")).resolves.toHaveLength(1);
    expect(findManyCalls[0]).toMatchObject({
      where: { reviewSessionId: "review_1" },
      orderBy: { sequence: "asc" },
    });
  });
});

function fakePrisma(overrides: {
  reviewSessionCreate?: (input: unknown) => Promise<unknown>;
  reviewSessionFindUnique?: (input: unknown) => Promise<unknown>;
  reviewSessionFindFirst?: (input: unknown) => Promise<unknown>;
  reviewSessionUpdateMany?: (input: unknown) => Promise<{ count: number }>;
  reviewSessionUpdate?: (input: unknown) => Promise<unknown>;
  reviewSessionItemFindUnique?: (input: unknown) => Promise<unknown>;
  reviewSessionItemUpdateMany?: (input: unknown) => Promise<{ count: number }>;
  reviewAnswerCreate?: (input: unknown) => Promise<unknown>;
  reviewAnswerFindUnique?: (input: unknown) => Promise<unknown>;
  reviewAnswerFindMany?: (input: unknown) => Promise<unknown[]>;
  vocabularyItemUpdate?: (input: unknown) => Promise<unknown>;
}): PrismaClient {
  const prisma = {
    $transaction: async (fn: (tx: PrismaClient) => Promise<unknown>) => fn(prisma as unknown as PrismaClient),
    reviewSession: {
      create: overrides.reviewSessionCreate ?? (async () => makeSession()),
      findUnique: overrides.reviewSessionFindUnique ?? (async () => makeSession()),
      findFirst: overrides.reviewSessionFindFirst ?? (async () => makeSession({ items: [makeSessionItem()] })),
      updateMany: overrides.reviewSessionUpdateMany ?? (async () => ({ count: 1 })),
      update: overrides.reviewSessionUpdate ?? (async () => ({})),
    },
    reviewSessionItem: {
      findUnique: overrides.reviewSessionItemFindUnique ?? (async () => makeSessionItem()),
      updateMany: overrides.reviewSessionItemUpdateMany ?? (async () => ({ count: 1 })),
    },
    reviewAnswer: {
      create: overrides.reviewAnswerCreate ?? (async () => makeAnswer()),
      findUnique: overrides.reviewAnswerFindUnique ?? (async () => null),
      findMany: overrides.reviewAnswerFindMany ?? (async () => [makeAnswer()]),
    },
    vocabularyItem: {
      update: overrides.vocabularyItemUpdate ?? (async () => ({})),
    },
  };

  return prisma as unknown as PrismaClient;
}

function makeSession(input: { items?: unknown[]; sourceExposureBatchId?: string | null } = {}) {
  return {
    id: "review_1",
    userId: "user_1",
    sourceExposureBatchId: input.sourceExposureBatchId ?? null,
    status: "active",
    currentSequence: 1,
    startedAt: now,
    expiresAt,
    lastInteractionAt: now,
    items: input.items ?? [makeSessionItem(), makeSessionItem({ vocabularyItemId: "vocab_2", sequence: 2, termSnapshot: "word2", meaningSnapshot: "meaning2" })],
  };
}

function makeSessionItem(
  input: {
    vocabularyItemId?: string;
    sequence?: number;
    termSnapshot?: string;
    meaningSnapshot?: string;
  } = {},
) {
  return {
    userId: "user_1",
    vocabularyItemId: input.vocabularyItemId ?? "vocab_1",
    sequence: input.sequence ?? 1,
    termSnapshot: input.termSnapshot ?? "word1",
    meaningSnapshot: input.meaningSnapshot ?? "meaning1",
  };
}

function makeAnswer() {
  return {
    reviewSessionId: "review_1",
    vocabularyItemId: "vocab_1",
    sequence: 1,
    result: "unsure",
    responseTimeMs: 5000,
    hintUsed: true,
    answeredAt: now,
  };
}

function makeSaveAnswerInput() {
  return {
    sessionId: "review_1",
    sequence: 1,
    result: "unsure" as const,
    responseTimeMs: 5000,
    hintUsed: true,
    answeredAt: now,
  };
}
