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

function fakePrisma(input: { users: unknown[]; calls?: unknown[] }): PrismaClient {
  return {
    user: {
      findMany: async (query: unknown) => {
        input.calls?.push(query);
        return input.users;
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
  } = {},
) {
  const id = input.id ?? "user_1";
  return {
    id,
    timezone: input.timezone ?? "Asia/Seoul",
    settings: input.settings === undefined ? makeSettings(id) : input.settings,
    vocabulary: Array.from({ length: input.vocabularyCount ?? 2 }, (_, index) => {
      const sequence = index + 1;
      return {
        id: `${id}_vocab_${sequence}`,
        term: `word${sequence}`,
        meaning: `meaning${sequence}`,
      };
    }),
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
