import type { PrismaClient } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { DailyExposurePlannerRunner } from "../../src/scheduler/daily-planner-runner.js";
import type { ExposurePlan } from "../../src/scheduler/planner.js";
import type { ExposurePlannerRepository, PersistExposurePlanResult } from "../../src/scheduler/planner-repository.js";

const beforeFirstSlot = new Date("2026-06-11T23:59:59.999Z");

describe("DailyExposurePlannerRunner", () => {
  it("queries active users with settings and active vocabulary", async () => {
    const calls: unknown[] = [];
    const runner = new DailyExposurePlannerRunner({
      prisma: fakePrisma({ users: [], calls }),
      repository: fakeRepository(async (plan) => ({
        createdBatches: plan.batches,
        skippedExistingCount: 0,
      })),
      now: () => beforeFirstSlot,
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
    const dailyStateUpserts: unknown[] = [];
    const runner = new DailyExposurePlannerRunner({
      prisma: fakePrisma({ users: [makeUser({ vocabularyCount: 10 })], dailyStateUpserts }),
      repository: fakeRepository(async (plan) => {
        persistedPlans.push(plan);
        return {
          createdBatches: plan.batches,
          skippedExistingCount: 0,
        };
      }),
      now: () => beforeFirstSlot,
    });

    const result = await runner.runOnce();

    expect(persistedPlans).toHaveLength(1);
    expect(persistedPlans[0]).toMatchObject({
      userId: "user_1",
      learningDate: "2026-06-12",
      plannedCount: 10,
    });
    expect(dailyStateUpserts[0]).toMatchObject({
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
        reviewedCount: 0,
        carryoverCount: 0,
        backlogCount: 0,
      },
      update: {
        targetCount: 10,
        carryoverCount: 0,
        backlogCount: 0,
      },
    });
    expect(result).toEqual({
      checkedUserCount: 1,
      plannedUserCount: 1,
      createdBatchCount: 2,
      skippedExistingBatchCount: 0,
      plannedWordCount: 10,
      excludedElapsedSlotCount: 0,
      timeExhaustedUserCount: 0,
    });
  });

  it("plans only the remaining canonical slots during a user's window", async () => {
    const persistedPlans: ExposurePlan[] = [];
    const dailyStateUpserts: unknown[] = [];
    const runner = new DailyExposurePlannerRunner({
      prisma: fakePrisma({ users: [makeUser({ vocabularyCount: 10 })], dailyStateUpserts }),
      repository: fakeRepository(async (plan) => {
        persistedPlans.push(plan);
        return { createdBatches: plan.batches, skippedExistingCount: 0 };
      }),
      now: () => new Date("2026-06-12T01:00:00.000Z"),
    });

    await expect(runner.runOnce()).resolves.toMatchObject({
      plannedUserCount: 1,
      createdBatchCount: 1,
      plannedWordCount: 5,
      excludedElapsedSlotCount: 1,
      timeExhaustedUserCount: 0,
    });
    expect(persistedPlans[0]?.batches).toHaveLength(1);
    expect(persistedPlans[0]?.batches[0]).toMatchObject({
      sequence: 2,
      scheduledLocalTime: "15:00",
    });
    expect(dailyStateUpserts[0]).toMatchObject({
      create: { carryoverCount: 5 },
      update: { carryoverCount: 5 },
    });
  });

  it("reports time exhaustion and persists carryover without overwriting existing daily state", async () => {
    const persistedPlans: ExposurePlan[] = [];
    const dailyStateUpserts: unknown[] = [];
    const runner = new DailyExposurePlannerRunner({
      prisma: fakePrisma({ users: [makeUser({ vocabularyCount: 10 })], dailyStateUpserts }),
      repository: fakeRepository(async (plan) => {
        persistedPlans.push(plan);
        return { createdBatches: plan.batches, skippedExistingCount: 0 };
      }),
      now: () => new Date("2026-06-12T07:00:00.000Z"),
    });

    await expect(runner.runOnce()).resolves.toMatchObject({
      plannedUserCount: 0,
      createdBatchCount: 0,
      plannedWordCount: 0,
      excludedElapsedSlotCount: 2,
      timeExhaustedUserCount: 1,
    });
    expect(persistedPlans).toHaveLength(0);
    expect(dailyStateUpserts[0]).toMatchObject({
      create: { carryoverCount: 10, backlogCount: 0 },
      update: {},
    });
  });

  it("reports an existing plan instead of misclassifying a late rerun as time exhaustion", async () => {
    const persistedPlans: ExposurePlan[] = [];
    const dailyStateUpserts: unknown[] = [];
    const runner = new DailyExposurePlannerRunner({
      prisma: fakePrisma({
        users: [makeUser({ vocabularyCount: 10 })],
        dailyStateUpserts,
        existingBatchCount: 2,
        existingBatchItemCount: 10,
      }),
      repository: fakeRepository(async (plan) => {
        persistedPlans.push(plan);
        return { createdBatches: plan.batches, skippedExistingCount: 0 };
      }),
      now: () => new Date("2026-06-12T07:00:00.000Z"),
    });

    await expect(runner.runOnce()).resolves.toMatchObject({
      plannedUserCount: 0,
      createdBatchCount: 0,
      skippedExistingBatchCount: 2,
      timeExhaustedUserCount: 0,
    });
    expect(persistedPlans).toHaveLength(0);
    expect(dailyStateUpserts[0]).toMatchObject({
      create: { carryoverCount: 0, backlogCount: 0 },
      update: {},
    });
  });

  it("preserves a partial existing plan and records only its unplanned capacity as carryover", async () => {
    const persistedPlans: ExposurePlan[] = [];
    const dailyStateUpserts: unknown[] = [];
    const runner = new DailyExposurePlannerRunner({
      prisma: fakePrisma({
        users: [makeUser({ vocabularyCount: 10 })],
        dailyStateUpserts,
        existingBatchCount: 1,
        existingBatchItemCount: 5,
      }),
      repository: fakeRepository(async (plan) => {
        persistedPlans.push(plan);
        return { createdBatches: plan.batches, skippedExistingCount: 0 };
      }),
      now: () => new Date("2026-06-12T01:00:00.000Z"),
    });

    await expect(runner.runOnce()).resolves.toMatchObject({
      plannedUserCount: 0,
      createdBatchCount: 0,
      skippedExistingBatchCount: 1,
      timeExhaustedUserCount: 0,
    });
    expect(persistedPlans).toHaveLength(0);
    expect(dailyStateUpserts[0]).toMatchObject({
      create: { carryoverCount: 5, backlogCount: 0 },
      update: {},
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
      now: () => beforeFirstSlot,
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

  it("stores carryover and backlog counts without resetting exposed or reviewed counts", async () => {
    const dailyStateUpserts: unknown[] = [];
    const runner = new DailyExposurePlannerRunner({
      prisma: fakePrisma({
        dailyStateUpserts,
        users: [
          makeUser({
            settings: {
              ...makeSettings("user_1"),
              dailyTargetCount: 2,
              maxPingsPerDay: 1,
            },
            vocabulary: Array.from({ length: 7 }, (_, index) => makeVocabulary(`v${index + 1}`)),
          }),
        ],
      }),
      repository: fakeRepository(async (plan) => ({ createdBatches: plan.batches, skippedExistingCount: 0 })),
      now: () => beforeFirstSlot,
    });

    await runner.runOnce();

    expect(dailyStateUpserts[0]).toMatchObject({
      create: {
        targetCount: 2,
        exposedCount: 0,
        reviewedCount: 0,
        carryoverCount: 2,
        backlogCount: 3,
      },
      update: {
        targetCount: 2,
        carryoverCount: 2,
        backlogCount: 3,
      },
    });
    const updateKeys = Object.keys((dailyStateUpserts[0] as { update: Record<string, unknown> }).update);
    expect(updateKeys).not.toContain("exposedCount");
    expect(updateKeys).not.toContain("reviewedCount");
  });

  it("stores planning state even when no batches can be scheduled", async () => {
    const persistedPlans: ExposurePlan[] = [];
    const dailyStateUpserts: unknown[] = [];
    const runner = new DailyExposurePlannerRunner({
      prisma: fakePrisma({
        dailyStateUpserts,
        users: [
          makeUser({
            settings: {
              ...makeSettings("user_1"),
              maxPingsPerDay: 0,
            },
            vocabularyCount: 10,
          }),
        ],
      }),
      repository: fakeRepository(async (plan) => {
        persistedPlans.push(plan);
        return { createdBatches: plan.batches, skippedExistingCount: 0 };
      }),
      now: () => beforeFirstSlot,
    });

    await expect(runner.runOnce()).resolves.toMatchObject({
      plannedUserCount: 0,
      createdBatchCount: 0,
      plannedWordCount: 0,
    });
    expect(persistedPlans).toHaveLength(0);
    expect(dailyStateUpserts[0]).toMatchObject({
      create: {
        targetCount: 10,
        carryoverCount: 10,
        backlogCount: 0,
      },
      update: {},
    });
  });

  it("counts capacity-limited target candidates as carryover", async () => {
    const dailyStateUpserts: unknown[] = [];
    const runner = new DailyExposurePlannerRunner({
      prisma: fakePrisma({
        dailyStateUpserts,
        users: [
          makeUser({
            settings: {
              ...makeSettings("user_1"),
              dailyTargetCount: 10,
              maxPingsPerDay: 1,
            },
            vocabularyCount: 10,
          }),
        ],
      }),
      repository: fakeRepository(async (plan) => ({ createdBatches: plan.batches, skippedExistingCount: 0 })),
      now: () => beforeFirstSlot,
    });

    await runner.runOnce();

    expect(dailyStateUpserts[0]).toMatchObject({
      create: {
        targetCount: 10,
        carryoverCount: 2,
        backlogCount: 0,
      },
      update: {
        targetCount: 10,
        carryoverCount: 2,
        backlogCount: 0,
      },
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
      now: () => beforeFirstSlot,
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
      now: () => beforeFirstSlot,
    });

    await expect(runner.runOnce()).resolves.toMatchObject({
      checkedUserCount: 1,
      plannedUserCount: 0,
      createdBatchCount: 0,
    });
    expect(persistedPlans).toHaveLength(0);
  });

  it("repairs missing daily state when a concurrent planner wins persistence", async () => {
    const dailyStateUpserts: unknown[] = [];
    const runner = new DailyExposurePlannerRunner({
      prisma: fakePrisma({
        users: [makeUser({ vocabularyCount: 10 })],
        dailyStateUpserts,
        existingPlanSummaries: [
          { batchCount: 0, itemCount: 0 },
          { batchCount: 2, itemCount: 10 },
        ],
      }),
      repository: fakeRepository(async () => ({
        createdBatches: [],
        skippedExistingCount: 2,
      })),
      now: () => beforeFirstSlot,
    });

    await expect(runner.runOnce()).resolves.toMatchObject({
      plannedUserCount: 1,
      createdBatchCount: 0,
      skippedExistingBatchCount: 2,
      plannedWordCount: 0,
    });
    expect(dailyStateUpserts[0]).toMatchObject({
      create: { carryoverCount: 0, backlogCount: 0 },
      update: {},
    });
  });

  it("repairs daily state after a mixed created-and-existing persistence result", async () => {
    const dailyStateUpserts: unknown[] = [];
    const runner = new DailyExposurePlannerRunner({
      prisma: fakePrisma({
        users: [makeUser({ vocabularyCount: 10 })],
        dailyStateUpserts,
        existingPlanSummaries: [
          { batchCount: 0, itemCount: 0 },
          { batchCount: 2, itemCount: 10 },
        ],
      }),
      repository: fakeRepository(async (plan) => ({
        createdBatches: plan.batches.slice(1),
        skippedExistingCount: 1,
      })),
      now: () => beforeFirstSlot,
    });

    await expect(runner.runOnce()).resolves.toMatchObject({
      plannedUserCount: 1,
      createdBatchCount: 1,
      skippedExistingBatchCount: 1,
      plannedWordCount: 5,
    });
    expect(dailyStateUpserts[0]).toMatchObject({
      create: { carryoverCount: 0, backlogCount: 0 },
      update: {},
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
      now: () => beforeFirstSlot,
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
          makeUser({
            id: "utc_user",
            timezone: "UTC",
            vocabularyCount: 1,
            settings: {
              ...makeSettings("utc_user"),
              maxPingsPerDay: 3,
            },
          }),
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

  it("plans only the active profile and snapshots its revision in identity and daily state", async () => {
    const persistedPlans: ExposurePlan[] = [];
    const dailyStateUpserts: unknown[] = [];
    const user = makeUser({ vocabularyCount: 0 });
    const activeVocabulary = [makeVocabulary("de_1", { term: "Bank", meaning: "은행" })];
    const profiledUser = {
      ...user,
      learningProfiles: [
        makeProfile("profile_de", "active", activeVocabulary),
        makeProfile("profile_fr", "paused", [makeVocabulary("fr_1", { term: "bonjour" })]),
      ],
    };
    const runner = new DailyExposurePlannerRunner({
      prisma: fakePrisma({ users: [profiledUser], dailyStateUpserts }),
      repository: fakeRepository(async (plan) => {
        persistedPlans.push(plan);
        return { createdBatches: plan.batches, skippedExistingCount: 0 };
      }),
      now: () => beforeFirstSlot,
    });

    await runner.runOnce();

    expect(persistedPlans[0]?.batches[0]?.items.map((item) => item.id)).toEqual(["de_1"]);
    expect(persistedPlans[0]?.batches[0]?.idempotencyKey).toBe(
      "exposure:profile_de:r3:2026-06-12:1",
    );
    expect(dailyStateUpserts[0]).toMatchObject({
      where: {
        learningProfileId_learningDate: {
          learningProfileId: "profile_de",
          learningDate: new Date("2026-06-12T00:00:00.000Z"),
        },
      },
      create: { learningProfileId: "profile_de" },
    });
  });
});

function makeProfile(
  id: string,
  status: "active" | "paused",
  vocabulary: ReturnType<typeof makeVocabulary>[],
) {
  return {
    id,
    userId: "user_1",
    targetLanguage: id === "profile_de" ? "de" : "fr",
    explanationLanguage: "ko",
    fallbackLanguage: null,
    fallbackOptIn: false,
    revision: 3,
    dailyTargetCount: 10,
    carryoverEnabled: true,
    scheduledActivationOn: null,
    status,
    updatedAt: new Date("2026-06-11T00:00:00.000Z"),
    vocabulary: vocabulary.map((item) => ({
      ...item,
      userId: "user_1",
      learningProfileId: id,
      normalizedTerm: item.term.toLowerCase(),
      meaningLanguage: "ko",
      sourceType: "manual",
      identityType: "custom_sense",
      identityKey: `custom:${item.id}`,
      corpusReleaseId: null,
      corpusSenseId: null,
      selectedGlossId: null,
    })),
  };
}

function fakePrisma(input: {
  users: unknown[];
  calls?: unknown[];
  reviewAnswers?: unknown[];
  dailyStateUpserts?: unknown[];
  existingBatchCount?: number;
  existingBatchItemCount?: number;
  existingPlanSummaries?: Array<{ batchCount: number; itemCount: number }>;
}): PrismaClient {
  let aggregateCall = 0;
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
    dailyLearningState: {
      upsert: async (query: unknown) => {
        input.dailyStateUpserts?.push(query);
        return {};
      },
    },
    exposureBatch: {
      aggregate: async () => {
        const summary = input.existingPlanSummaries?.[aggregateCall++] ?? {
          batchCount: input.existingBatchCount ?? 0,
          itemCount: input.existingBatchItemCount ?? 0,
        };
        return {
          _count: { _all: summary.batchCount },
          _sum: { itemCount: summary.itemCount },
        };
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
