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
          return makeSession({ sourceExposureBatchId: "batch_1" });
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
        learningProfileId: "profile_de",
        profileRevision: 3,
        targetLanguageSnapshot: "de",
        explanationLanguageSnapshot: "ko",
        startedAt: now,
        status: "active",
        itemCount: 2,
        currentSequence: 1,
        expiresAt,
        lastInteractionAt: now,
        items: {
          create: [
            { userId: "user_1", vocabularyItemId: "vocab_1", sequence: 1, termSnapshot: "word1", meaningSnapshot: "meaning1", meaningLanguageSnapshot: "ko" },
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
    expect(session.items).toMatchObject([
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
    const dailyUpserts: unknown[] = [];
    const repository = new PrismaReviewRepository(
      fakePrisma({
        reviewSessionFindFirst: async () => null,
        reviewAnswerCreate: async (input) => {
          answerCreates.push(input);
          return makeAnswer();
        },
        dailyLearningStateUpsert: async (input) => {
          dailyUpserts.push(input);
          return {};
        },
      }),
    );

    await expect(repository.saveAnswer(makeSaveAnswerInput())).resolves.toBe("stale");
    expect(answerCreates).toHaveLength(0);
    expect(dailyUpserts).toHaveLength(0);
  });

  it("creates answers and updates session item, session, and vocabulary state", async () => {
    const calls = {
      answerCreate: [] as unknown[],
      dailyUpsert: [] as unknown[],
      itemUpdateMany: [] as unknown[],
      sessionUpdateMany: [] as unknown[],
      sessionUpdate: [] as unknown[],
      vocabularyUpdate: [] as unknown[],
    };
    const repository = new PrismaReviewRepository(
      fakePrisma({
        reviewSessionFindFirst: async () => makeSession({ items: [makeSessionItem()] }),
        reviewSessionUpdateMany: async (input) => {
          calls.sessionUpdateMany.push(input);
          return { count: 1 };
        },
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
        dailyLearningStateUpsert: async (input) => {
          calls.dailyUpsert.push(input);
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
    expect(calls.itemUpdateMany[0]).toMatchObject({
      where: { reviewSessionId: "review_1", sequence: 1, responsePhase: "recall_pending" },
      data: { responsePhase: "meaning_revealed", meaningRevealedAt: now, hintUsed: true },
    });
    expect(calls.sessionUpdateMany[0]).toMatchObject({
      where: { id: "review_1", status: "active", currentSequence: 1 },
      data: { lastInteractionAt: now },
    });
    expect(calls.vocabularyUpdate[0]).toMatchObject({
      where: { id: "vocab_1" },
      data: {
        lastReviewedAt: now,
        reviewCount: { increment: 1 },
        mistakeCount: { increment: 1 },
      },
    });
    expect(calls.dailyUpsert[0]).toMatchObject({
      where: {
        userId_learningDate: {
          userId: "user_1",
          learningDate: new Date("2026-06-12T00:00:00.000Z"),
        },
      },
      create: {
        userId: "user_1",
        learningDate: new Date("2026-06-12T00:00:00.000Z"),
        targetCount: 10,
        exposedCount: 0,
        reviewedCount: 1,
        carryoverCount: 0,
        backlogCount: 0,
      },
      update: {
        reviewedCount: { increment: 1 },
      },
    });
  });

  it("keeps the session on the reveal phase after saving the final recall", async () => {
    const sessionUpdates: unknown[] = [];
    const repository = new PrismaReviewRepository(
      fakePrisma({
        reviewSessionFindFirst: async () => makeSession({ items: [makeSessionItem()] }),
        reviewSessionUpdateMany: async (input) => {
          sessionUpdates.push(input);
          return { count: 1 };
        },
      }),
    );

    await expect(repository.saveAnswer(makeSaveAnswerInput())).resolves.toMatchObject({
      sessionId: "review_1",
    });
    expect(sessionUpdates[0]).toMatchObject({
      where: { id: "review_1", status: "active", currentSequence: 1 },
      data: { lastInteractionAt: now },
    });
  });

  it("advances on Next and stores the next question shown_at atomically", async () => {
    const itemUpdates: unknown[] = [];
    const sessionUpdates: unknown[] = [];
    const repository = new PrismaReviewRepository(
      fakePrisma({
        reviewSessionFindUnique: async () =>
          makeSession({
            answers: [{ id: "answer_1" }],
            items: [
              makeSessionItem({ responsePhase: "meaning_revealed", meaningRevealedAt: now }),
              makeSessionItem({
                vocabularyItemId: "vocab_2",
                sequence: 2,
                termSnapshot: "word2",
                meaningSnapshot: "meaning2",
                responsePhase: "queued",
                questionShownAt: null,
              }),
            ],
          }),
        reviewSessionItemUpdateMany: async (input) => {
          itemUpdates.push(input);
          return { count: 1 };
        },
        reviewSessionUpdateMany: async (input) => {
          sessionUpdates.push(input);
          return { count: 1 };
        },
      }),
    );
    const shownAt = new Date("2026-06-12T00:00:09.000Z");

    await expect(
      repository.advanceAfterReveal({
        sessionId: "review_1",
        sequence: 1,
        advancedAt: shownAt,
        nextQuestionShownAt: shownAt,
        transition: { type: "advance", nextSequence: 2 },
      }),
    ).resolves.toBe("advanced");

    expect(itemUpdates[0]).toMatchObject({
      where: { reviewSessionId: "review_1", sequence: 1, responsePhase: "meaning_revealed" },
      data: { responsePhase: "advanced", advancedAt: shownAt },
    });
    expect(itemUpdates[1]).toMatchObject({
      where: { reviewSessionId: "review_1", sequence: 2, responsePhase: "queued", questionShownAt: null },
      data: { responsePhase: "recall_pending", questionShownAt: shownAt },
    });
    expect(sessionUpdates[0]).toMatchObject({
      data: { currentSequence: 2, lastInteractionAt: shownAt },
    });
  });

  it("uses the session user's local date for review daily state", async () => {
    const dailyUpserts: unknown[] = [];
    const answeredAt = new Date("2026-06-11T15:30:00.000Z");
    const repository = new PrismaReviewRepository(
      fakePrisma({
        reviewSessionFindFirst: async () =>
          makeSession({
            items: [makeSessionItem()],
            timezone: "Asia/Seoul",
          }),
        reviewAnswerCreate: async () => ({ ...makeAnswer(), answeredAt }),
        dailyLearningStateUpsert: async (input) => {
          dailyUpserts.push(input);
          return {};
        },
      }),
    );

    await expect(repository.saveAnswer(makeSaveAnswerInput({ answeredAt }))).resolves.toMatchObject({
      answeredAt,
    });

    expect(dailyUpserts[0]).toMatchObject({
      where: {
        userId_learningDate: {
          userId: "user_1",
          learningDate: new Date("2026-06-12T00:00:00.000Z"),
        },
      },
      create: {
        learningDate: new Date("2026-06-12T00:00:00.000Z"),
      },
      update: {
        reviewedCount: { increment: 1 },
      },
    });
  });

  it("falls back to target count zero when review creates daily state without settings", async () => {
    const dailyUpserts: unknown[] = [];
    const repository = new PrismaReviewRepository(
      fakePrisma({
        reviewSessionFindFirst: async () =>
          makeSession({
            items: [makeSessionItem()],
            settings: null,
          }),
        dailyLearningStateUpsert: async (input) => {
          dailyUpserts.push(input);
          return {};
        },
      }),
    );

    await expect(repository.saveAnswer(makeSaveAnswerInput())).resolves.toMatchObject({
      sessionId: "review_1",
    });

    expect(dailyUpserts[0]).toMatchObject({
      create: {
        targetCount: 0,
        exposedCount: 0,
        reviewedCount: 1,
        carryoverCount: 0,
        backlogCount: 0,
      },
      update: {
        reviewedCount: { increment: 1 },
      },
    });
  });

  it("returns duplicate only when a P2002 answer already exists", async () => {
    const dailyUpserts: unknown[] = [];
    const repository = new PrismaReviewRepository(
      fakePrisma({
        reviewSessionFindFirst: async () => makeSession({ items: [makeSessionItem()] }),
        reviewAnswerCreate: async () => {
          throw { code: "P2002" };
        },
        reviewAnswerFindUnique: async () => ({ id: "answer_1" }),
        dailyLearningStateUpsert: async (input) => {
          dailyUpserts.push(input);
          return {};
        },
      }),
    );

    await expect(repository.saveAnswer(makeSaveAnswerInput())).resolves.toBe("duplicate");
    expect(dailyUpserts).toHaveLength(0);
  });

  it("returns stale and skips post-transition effects when answer transition updates no rows", async () => {
    const calls = {
      answerCreate: [] as unknown[],
      dailyUpsert: [] as unknown[],
      vocabularyUpdate: [] as unknown[],
    };
    const repository = new PrismaReviewRepository(
      fakePrisma({
        reviewSessionFindFirst: async () => makeSession({ items: [makeSessionItem()] }),
        reviewSessionUpdateMany: async () => ({ count: 0 }),
        reviewAnswerCreate: async (input) => {
          calls.answerCreate.push(input);
          return makeAnswer();
        },
        vocabularyItemUpdate: async (input) => {
          calls.vocabularyUpdate.push(input);
          return {};
        },
        dailyLearningStateUpsert: async (input) => {
          calls.dailyUpsert.push(input);
          return {};
        },
      }),
    );

    await expect(repository.saveAnswer(makeSaveAnswerInput())).resolves.toBe("stale");
    expect(calls.answerCreate).toHaveLength(1);
    expect(calls.vocabularyUpdate).toHaveLength(0);
    expect(calls.dailyUpsert).toHaveLength(0);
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

  it("returns false when session state transitions update no rows", async () => {
    const updates: unknown[] = [];
    const repository = new PrismaReviewRepository(
      fakePrisma({
        reviewSessionUpdateMany: async (input) => {
          updates.push(input);
          return { count: 0 };
        },
      }),
    );

    await expect(repository.setCurrentSequence("review_1", 2, now)).resolves.toBe(false);
    await expect(repository.completeSession("review_1", now)).resolves.toBe(false);
    await expect(repository.setSessionStatus("review_1", "abandoned", now)).resolves.toBe(false);

    expect(updates).toHaveLength(3);
    expect(updates[0]).toMatchObject({
      where: { id: "review_1", status: "active" },
      data: { currentSequence: 2, lastInteractionAt: now },
    });
    expect(updates[1]).toMatchObject({
      where: { id: "review_1", status: "active" },
      data: { status: "completed", endedAt: now, lastInteractionAt: now },
    });
    expect(updates[2]).toMatchObject({
      where: { id: "review_1", status: "active" },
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
  dailyLearningStateUpsert?: (input: unknown) => Promise<unknown>;
  exposureBatchFindFirst?: (input: unknown) => Promise<unknown>;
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
    dailyLearningState: {
      upsert: overrides.dailyLearningStateUpsert ?? (async () => ({})),
    },
    exposureBatch: {
      findFirst:
        overrides.exposureBatchFindFirst ??
        (async () => ({
          learningProfileId: "profile_de",
          profileRevision: 3,
          targetLanguageSnapshot: "de",
          explanationLanguageSnapshot: "ko",
          items: [
            {
              vocabularyItemId: "vocab_1",
              termSnapshot: "word1",
              meaningSnapshot: "meaning1",
              sourceTypeSnapshot: "manual",
              meaningLanguageSnapshot: "ko",
              corpusReleaseIdSnapshot: null,
              corpusSenseIdSnapshot: null,
              selectedGlossIdSnapshot: null,
              displaySnapshot: { term: "word1", meaning: "meaning1" },
              rendererVersion: "exposure-v2",
            },
            {
              vocabularyItemId: "vocab_2",
              termSnapshot: "word2",
              meaningSnapshot: "meaning2",
              sourceTypeSnapshot: "manual",
              meaningLanguageSnapshot: "ko",
              corpusReleaseIdSnapshot: null,
              corpusSenseIdSnapshot: null,
              selectedGlossIdSnapshot: null,
              displaySnapshot: { term: "word2", meaning: "meaning2" },
              rendererVersion: "exposure-v2",
            },
          ],
        })),
    },
  };

  return prisma as unknown as PrismaClient;
}

function makeSession(
  input: {
    items?: unknown[];
    answers?: unknown[];
    sourceExposureBatchId?: string | null;
    settings?: { dailyTargetCount: number } | null;
    timezone?: string;
  } = {},
) {
  return {
    id: "review_1",
    userId: "user_1",
    sourceExposureBatchId: input.sourceExposureBatchId ?? null,
    status: "active",
    currentSequence: 1,
    startedAt: now,
    expiresAt,
    lastInteractionAt: now,
    user: {
      timezone: input.timezone ?? "Asia/Seoul",
      settings: input.settings === undefined ? { dailyTargetCount: 10 } : input.settings,
    },
    items: input.items ?? [makeSessionItem(), makeSessionItem({ vocabularyItemId: "vocab_2", sequence: 2, termSnapshot: "word2", meaningSnapshot: "meaning2" })],
    answers: input.answers ?? [],
  };
}

function makeSessionItem(
  input: {
    vocabularyItemId?: string;
    sequence?: number;
    termSnapshot?: string;
    meaningSnapshot?: string;
    responsePhase?: "queued" | "recall_pending" | "meaning_revealed" | "advanced";
    questionShownAt?: Date | null;
    meaningRevealedAt?: Date | null;
  } = {},
) {
  return {
    reviewSessionId: "review_1",
    userId: "user_1",
    vocabularyItemId: input.vocabularyItemId ?? "vocab_1",
    sequence: input.sequence ?? 1,
    termSnapshot: input.termSnapshot ?? "word1",
    meaningSnapshot: input.meaningSnapshot ?? "meaning1",
    responsePhase: input.responsePhase ?? "recall_pending",
    promptVersion: "review-recall-v2",
    questionShownAt: input.questionShownAt === undefined ? now : input.questionShownAt,
    meaningRevealedAt: input.meaningRevealedAt ?? null,
    advancedAt: null,
    hintUsed: false,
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

function makeSaveAnswerInput(input: { answeredAt?: Date } = {}) {
  return {
    sessionId: "review_1",
    sequence: 1,
    result: "unsure" as const,
    responseTimeMs: 5000,
    hintUsed: true,
    answeredAt: input.answeredAt ?? now,
  };
}
