import type { PrismaClient } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { PrismaExposureSenderRepository } from "../../src/exposure/prisma-sender-repository.js";

const now = new Date("2026-06-12T00:01:00.000Z");

describe("PrismaExposureSenderRepository", () => {
  it("claims a due active batch with a raw locked update and hydrates ordered items", async () => {
    const queryCalls: unknown[] = [];
    const findUniqueCalls: unknown[] = [];
    const repository = new PrismaExposureSenderRepository(
      fakePrisma({
        queryRaw: async (...args) => {
          queryCalls.push(args);
          return [{ id: "batch_1" }];
        },
        exposureBatchFindUnique: async (input) => {
          findUniqueCalls.push(input);
          return makePrismaBatch();
        },
      }),
    );

    const batch = await repository.claimNextDueBatch(now, "worker_1");

    expect(queryCalls).toHaveLength(1);
    const claimSql = String((queryCalls[0] as [TemplateStringsArray])[0]);
    expect(claimSql).toContain("FOR UPDATE SKIP LOCKED");
    expect(claimSql).toContain("stale_learning_profile");
    expect(claimSql).toContain("active_profile.revision = exposure_batches.profile_revision");
    expect(claimSql).toContain("INNER JOIN user_settings");
    expect(claimSql).toContain("exposure_batches.learning_date");
    expect(claimSql).toContain("AT TIME ZONE users.timezone");
    expect(claimSql).toContain("user_settings.allowed_window_start::time");
    expect(claimSql).toContain("user_settings.allowed_window_end::time");
    expect(claimSql).toContain("sent_batches.status = 'sent'");
    expect(claimSql).toContain("user_settings.max_pings_per_day");
    expect(findUniqueCalls[0]).toMatchObject({
      where: { id: "batch_1" },
      include: {
        user: { include: { settings: true } },
        items: {
          orderBy: { sequence: "asc" },
        },
      },
    });
    expect(batch).toMatchObject({
      id: "batch_1",
      userId: "user_1",
      chatId: "12345",
      status: "sending",
      attemptCount: 1,
      lockOwner: "worker_1",
      items: [
        { id: "vocab_1", term: "Apfel", meaning: "사과", article: "der", example: "Der Apfel ist rot." },
      ],
    });
  });

  it("returns null when no due batch is claimed", async () => {
    const repository = new PrismaExposureSenderRepository(
      fakePrisma({
        queryRaw: async () => [],
      }),
    );

    await expect(repository.claimNextDueBatch(now, "worker_1")).resolves.toBeNull();
  });

  it("records sent batches only when the lock owner matches", async () => {
    const calls = {
      updateMany: [] as unknown[],
      findUniqueOrThrow: [] as unknown[],
      eventCreate: [] as unknown[],
      vocabularyUpdate: [] as unknown[],
      dailyUpsert: [] as unknown[],
    };
    const repository = new PrismaExposureSenderRepository(
      fakePrisma({
        exposureBatchUpdateMany: async (input) => {
          calls.updateMany.push(input);
          return { count: 1 };
        },
        exposureBatchFindUniqueOrThrow: async (input) => {
          calls.findUniqueOrThrow.push(input);
          return makePrismaBatch();
        },
        exposureEventCreate: async (input) => {
          calls.eventCreate.push(input);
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

    await expect(
      repository.markBatchSent({
        batchId: "batch_1",
        lockOwner: "worker_1",
        telegramMessageId: "100",
        sentAt: now,
      }),
    ).resolves.toBe(true);

    expect(calls.updateMany[0]).toMatchObject({
      where: { id: "batch_1", status: "sending", lockOwner: "worker_1" },
      data: {
        status: "sent",
        sentAt: now,
        telegramMessageId: "100",
        lockedAt: null,
        lockOwner: null,
        lastError: null,
      },
    });
    expect(calls.eventCreate).toHaveLength(1);
    expect(calls.eventCreate[0]).toMatchObject({
      data: {
        userId: "user_1",
        vocabularyItemId: "vocab_1",
        batchId: "batch_1",
        sequence: 1,
        source: "scheduled",
        status: "sent",
        sentAt: now,
        telegramMessageId: "100",
      },
    });
    expect(calls.vocabularyUpdate[0]).toMatchObject({
      where: { id: "vocab_1" },
      data: {
        lastExposedAt: now,
        exposureCount: { increment: 1 },
      },
    });
    expect(calls.dailyUpsert[0]).toMatchObject({
      where: {
        userId_learningDate: {
          userId: "user_1",
          learningDate: new Date("2026-06-12T00:00:00.000Z"),
        },
      },
      update: {
        exposedCount: { increment: 1 },
      },
    });
  });

  it("does not create events when the sent lock guard fails", async () => {
    const eventCalls: unknown[] = [];
    const repository = new PrismaExposureSenderRepository(
      fakePrisma({
        exposureBatchUpdateMany: async () => ({ count: 0 }),
        exposureEventCreate: async (input) => {
          eventCalls.push(input);
          return {};
        },
      }),
    );

    await expect(
      repository.markBatchSent({
        batchId: "batch_1",
        lockOwner: "other",
        telegramMessageId: "100",
        sentAt: now,
      }),
    ).resolves.toBe(false);
    expect(eventCalls).toHaveLength(0);
  });

  it("records failed batches with retry metadata in lastError", async () => {
    const updateManyCalls: unknown[] = [];
    const repository = new PrismaExposureSenderRepository(
      fakePrisma({
        exposureBatchUpdateMany: async (input) => {
          updateManyCalls.push(input);
          return { count: 1 };
        },
      }),
    );

    await expect(
      repository.markBatchFailed({
        batchId: "batch_1",
        lockOwner: "worker_1",
        reason: "rate_limited",
        error: "Too Many Requests",
        failedAt: now,
        retryAfterSeconds: 30,
      }),
    ).resolves.toBe(true);

    expect(updateManyCalls[0]).toMatchObject({
      where: { id: "batch_1", status: "sending", lockOwner: "worker_1" },
      data: {
        status: "failed",
        lockedAt: null,
        lockOwner: null,
        lastError: "rate_limited: Too Many Requests; retry_after=30",
      },
    });
  });
});

function fakePrisma(overrides: {
  queryRaw?: (...args: unknown[]) => Promise<unknown>;
  exposureBatchFindUnique?: (input: unknown) => Promise<unknown>;
  exposureBatchFindUniqueOrThrow?: (input: unknown) => Promise<unknown>;
  exposureBatchUpdateMany?: (input: unknown) => Promise<{ count: number }>;
  exposureEventCreate?: (input: unknown) => Promise<unknown>;
  vocabularyItemUpdate?: (input: unknown) => Promise<unknown>;
  dailyLearningStateUpsert?: (input: unknown) => Promise<unknown>;
}): PrismaClient {
  const prisma = {
    $queryRaw: overrides.queryRaw ?? (async () => []),
    $transaction: async (fn: (tx: PrismaClient) => Promise<unknown>) => fn(prisma as unknown as PrismaClient),
    exposureBatch: {
      findUnique: overrides.exposureBatchFindUnique ?? (async () => null),
      findUniqueOrThrow: overrides.exposureBatchFindUniqueOrThrow ?? (async () => makePrismaBatch()),
      updateMany: overrides.exposureBatchUpdateMany ?? (async () => ({ count: 1 })),
    },
    exposureEvent: {
      create: overrides.exposureEventCreate ?? (async () => ({})),
    },
    vocabularyItem: {
      update: overrides.vocabularyItemUpdate ?? (async () => ({})),
    },
    dailyLearningState: {
      upsert: overrides.dailyLearningStateUpsert ?? (async () => ({})),
    },
  };

  return prisma as unknown as PrismaClient;
}

function makePrismaBatch() {
  return {
    id: "batch_1",
    userId: "user_1",
    learningDate: new Date("2026-06-12T00:00:00.000Z"),
    scheduledFor: new Date("2026-06-12T00:00:00.000Z"),
    scheduledLocalTime: "09:00",
    idempotencyKey: "exposure:user_1:2026-06-12:1",
    status: "sending",
    itemCount: 1,
    attemptCount: 1,
    lockOwner: "worker_1",
    user: {
      telegramUserId: "12345",
      status: "active",
    },
    items: [
      {
        userId: "user_1",
        vocabularyItemId: "vocab_1",
        sequence: 1,
        source: "scheduled",
        termSnapshot: "Apfel",
        meaningSnapshot: "사과",
        displaySnapshot: { term: "Apfel", meaning: "사과", article: "der", example: "Der Apfel ist rot." },
      },
    ],
  };
}
