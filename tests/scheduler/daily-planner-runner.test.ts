import type { PrismaClient } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { DailyExposurePlannerRunner } from "../../src/scheduler/daily-planner-runner.js";
import type { ExposurePlan } from "../../src/scheduler/planner.js";
import type { ExposurePlannerRepository, PersistExposurePlanResult } from "../../src/scheduler/planner-repository.js";

describe("DailyExposurePlannerRunner", () => {
  it("queries active users with settings and active vocabulary", async () => {
    const calls: unknown[] = [];
    const runner = new DailyExposurePlannerRunner({
      prisma: fakePrisma({ users: [], calls }),
      repository: fakeRepository(async (plan) => ({
        createdBatches: plan.batches,
        skippedExistingCount: 0,
      })),
      now: () => new Date("2026-06-12T00:00:00.000Z"),
    });

    await runner.runOnce();

    expect(calls[0]).toMatchObject({
      where: { status: "active" },
      include: {
        settings: true,
        vocabulary: {
          where: { status: "active" },
          orderBy: [{ lastExposedAt: "asc" }, { createdAt: "asc" }, { id: "asc" }],
        },
      },
      orderBy: { id: "asc" },
    });
  });

  it("plans active users with vocabulary and persists exposure batches", async () => {
    const persistedPlans: ExposurePlan[] = [];
    const runner = new DailyExposurePlannerRunner({
      prisma: fakePrisma({ users: [makeUser({ vocabularyCount: 10 })] }),
      repository: fakeRepository(async (plan) => {
        persistedPlans.push(plan);
        return {
          createdBatches: plan.batches,
          skippedExistingCount: 0,
        };
      }),
      now: () => new Date("2026-06-12T00:00:00.000Z"),
    });

    const result = await runner.runOnce();

    expect(persistedPlans).toHaveLength(1);
    expect(persistedPlans[0]).toMatchObject({
      userId: "user_1",
      learningDate: "2026-06-12",
      plannedCount: 10,
    });
    expect(result).toEqual({
      checkedUserCount: 1,
      plannedUserCount: 1,
      createdBatchCount: 2,
      skippedExistingBatchCount: 0,
      plannedWordCount: 10,
    });
  });

  it("prioritizes weak review answers in the next exposure plan", async () => {
    const persistedPlans: ExposurePlan[] = [];
    const calls: unknown[] = [];
    const runner = new DailyExposurePlannerRunner({
      prisma: fakePrisma({
        calls,
        users: [
          makeUser({
            vocabulary: [
              makeVocabulary("v1", { createdAt: new Date("2026-06-10T00:00:00.000Z") }),
              makeVocabulary("v2", { lastExposedAt: new Date("2026-06-01T00:00:00.000Z") }),
              makeVocabulary("weak_unknown", { lastExposedAt: new Date("2026-06-11T00:00:00.000Z") }),
              makeVocabulary("weak_unsure", { lastExposedAt: new Date("2026-06-11T00:00:00.000Z") }),
            ],
          }),
        ],
        reviewAnswers: [
          { vocabularyItemId: "weak_unsure", result: "unsure", answeredAt: new Date("2026-06-12T00:10:00.000Z") },
          { vocabularyItemId: "weak_unknown", result: "unknown", answeredAt: new Date("2026-06-12T00:00:00.000Z") },
        ],
      }),
      repository: fakeRepository(async (plan) => {
        persistedPlans.push(plan);
        return {
          createdBatches: plan.batches,
          skippedExistingCount: 0,
        };
      }),
      now: () => new Date("2026-06-12T00:00:00.000Z"),
    });

    await runner.runOnce();

    expect(persistedPlans[0]?.batches[0]?.items.map((item) => item.id)).toEqual(["weak_unknown", "weak_unsure", "v1", "v2"]);
    expect(calls[1]).toMatchObject({
      where: {
        reviewSession: {
          userId: "user_1",
        },
        result: {
          in: ["unsure", "unknown"],
        },
        vocabularyItem: {
          status: "active",
        },
      },
      orderBy: [{ answeredAt: "desc" }, { vocabularyItemId: "asc" }],
      take: 20,
    });
  });

  it("deduplicates review signals by latest answer per vocabulary item", async () => {
    const runner = new DailyExposurePlannerRunner({
      prisma: fakePrisma({
        users: [],
        reviewAnswers: [
          { vocabularyItemId: "v1", result: "unknown", answeredAt: new Date("2026-06-12T00:10:00.000Z") },
          { vocabularyItemId: "v1", result: "unsure", answeredAt: new Date("2026-06-12T00:00:00.000Z") },
          { vocabularyItemId: "v2", result: "unsure", answeredAt: new Date("2026-06-12T00:05:00.000Z") },
        ],
      }),
      repository: fakeRepository(async (plan) => ({ createdBatches: plan.batches, skippedExistingCount: 0 })),
      now: () => new Date("2026-06-12T00:00:00.000Z"),
    });

    await expect(runner.listReviewSignals("user_1", 20)).resolves.toEqual([
      { vocabularyItemId: "v1", result: "unknown", answeredAt: new Date("2026-06-12T00:10:00.000Z") },
      { vocabularyItemId: "v2", result: "unsure", answeredAt: new Date("2026-06-12T00:05:00.000Z") },
    ]);
  });

  it("skips active users without vocabulary", async () => {
    const persistedPlans: ExposurePlan[] = [];
    const runner = new DailyExposurePlannerRunner({
      prisma: fakePrisma({ users: [{ ...makeUser(), vocabulary: [] }] }),
      repository: fakeRepository(async (plan) => {
        persistedPlans.push(plan);
        return {
          createdBatches: plan.batches,
          skippedExistingCount: 0,
        };
      }),
      now: () => new Date("2026-06-12T00:00:00.000Z"),
    });

    await expect(runner.runOnce()).resolves.toMatchObject({
      checkedUserCount: 1,
      plannedUserCount: 0,
      createdBatchCount: 0,
    });
    expect(persistedPlans).toHaveLength(0);
  });

  it("reports skipped existing batches from the planner repository", async () => {
    const runner = new DailyExposurePlannerRunner({
      prisma: fakePrisma({ users: [makeUser({ vocabularyCount: 10 })] }),
      repository: fakeRepository(async () => ({
        createdBatches: [],
        skippedExistingCount: 2,
      })),
      now: () => new Date("2026-06-12T00:00:00.000Z"),
    });

    await expect(runner.runOnce()).resolves.toMatchObject({
      plannedUserCount: 1,
      createdBatchCount: 0,
      skippedExistingBatchCount: 2,
      plannedWordCount: 0,
    });
  });

  it("uses default settings when a user has no settings row", async () => {
    const persistedPlans: ExposurePlan[] = [];
    const runner = new DailyExposurePlannerRunner({
      prisma: fakePrisma({ users: [makeUser({ settings: null, vocabularyCount: 10 })] }),
      repository: fakeRepository(async (plan) => {
        persistedPlans.push(plan);
        return {
          createdBatches: plan.batches,
          skippedExistingCount: 0,
        };
      }),
      now: () => new Date("2026-06-12T00:00:00.000Z"),
    });

    await runner.runOnce();

    expect(persistedPlans[0]?.plannedCount).toBe(10);
    expect(persistedPlans[0]?.batches).toHaveLength(2);
    expect(persistedPlans[0]?.batches.map((batch) => batch.scheduledLocalTime)).toEqual(["09:00", "15:00"]);
  });

  it("derives learning date from each user's timezone", async () => {
    const persistedPlans: ExposurePlan[] = [];
    const runner = new DailyExposurePlannerRunner({
      prisma: fakePrisma({
        users: [
          makeUser({ id: "seoul_user", timezone: "Asia/Seoul", vocabularyCount: 1 }),
          makeUser({ id: "utc_user", timezone: "UTC", vocabularyCount: 1 }),
        ],
      }),
      repository: fakeRepository(async (plan) => {
        persistedPlans.push(plan);
        return {
          createdBatches: plan.batches,
          skippedExistingCount: 0,
        };
      }),
      now: () => new Date("2026-06-11T15:30:00.000Z"),
    });

    await runner.runOnce();

    expect(persistedPlans.map((plan) => [plan.userId, plan.learningDate])).toEqual([
      ["seoul_user", "2026-06-12"],
      ["utc_user", "2026-06-11"],
    ]);
  });
});

function fakePrisma(input: { users: unknown[]; calls?: unknown[]; reviewAnswers?: unknown[] }): PrismaClient {
  return {
    user: {
      findMany: async (query: unknown) => {
        input.calls?.push(query);
        return input.users;
      },
    },
    reviewAnswer: {
      findMany: async (query: unknown) => {
        input.calls?.push(query);
        return input.reviewAnswers ?? [];
      },
    },
  } as unknown as PrismaClient;
}

function fakeRepository(persist: (plan: ExposurePlan) => Promise<PersistExposurePlanResult>): ExposurePlannerRepository {
  return {
    persistExposurePlan: persist,
  };
}

function makeUser(
  input: {
    id?: string;
    timezone?: string;
    settings?: ReturnType<typeof makeSettings> | null;
    vocabularyCount?: number;
    vocabulary?: ReturnType<typeof makeVocabulary>[];
  } = {},
) {
  const id = input.id ?? "user_1";
  return {
    id,
    timezone: input.timezone ?? "Asia/Seoul",
    settings: input.settings === undefined ? makeSettings(id) : input.settings,
    vocabulary:
      input.vocabulary ??
      Array.from({ length: input.vocabularyCount ?? 2 }, (_, index) => {
        const sequence = index + 1;
        return makeVocabulary(`${id}_vocab_${sequence}`, {
          term: `word${sequence}`,
          meaning: `meaning${sequence}`,
          createdAt: new Date(`2026-06-${String(sequence).padStart(2, "0")}T00:00:00.000Z`),
        });
      }),
  };
}

function makeVocabulary(
  id: string,
  input: {
    term?: string;
    meaning?: string;
    status?: string;
    lastExposedAt?: Date | null;
    createdAt?: Date;
    exposureCount?: number;
    mistakeCount?: number;
  } = {},
) {
  return {
    id,
    term: input.term ?? id,
    meaning: input.meaning ?? `${id} meaning`,
    status: input.status ?? "active",
    lastExposedAt: input.lastExposedAt ?? null,
    createdAt: input.createdAt ?? new Date("2026-06-01T00:00:00.000Z"),
    exposureCount: input.exposureCount ?? 0,
    mistakeCount: input.mistakeCount ?? 0,
  };
}

function makeSettings(userId: string) {
  return {
    userId,
    dailyTargetCount: 10,
    allowedWindowStart: "09:00",
    allowedWindowEnd: "21:00",
    maxPingsPerDay: 2,
    minPingIntervalMinutes: 90,
    carryoverEnabled: true,
  };
}
