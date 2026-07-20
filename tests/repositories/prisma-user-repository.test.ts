import type { PrismaClient } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { PrismaUserRepository } from "../../src/repositories/prisma-repositories.js";

describe("PrismaUserRepository", () => {
  it("updates MVP settings with an explicit upsert payload", async () => {
    const upsertCalls: unknown[] = [];
    const repository = new PrismaUserRepository(
      fakePrisma({
        userSettingsUpsert: async (input) => {
          upsertCalls.push(input);
          return makeSettings({
            dailyTargetCount: 12,
            allowedWindowStart: "08:30",
            allowedWindowEnd: "20:30",
            maxPingsPerDay: 3,
          });
        },
      }),
    );

    await expect(
      repository.updateSettings("user_1", {
        dailyTargetCount: 12,
        allowedWindowStart: "08:30",
        allowedWindowEnd: "20:30",
        maxPingsPerDay: 3,
      }),
    ).resolves.toMatchObject({
      dailyTargetCount: 12,
      allowedWindowStart: "08:30",
      allowedWindowEnd: "20:30",
      maxPingsPerDay: 3,
    });

    expect(upsertCalls[0]).toMatchObject({
      where: { userId: "user_1" },
      create: {
        userId: "user_1",
        dailyTargetCount: 12,
        allowedWindowStart: "08:30",
        allowedWindowEnd: "20:30",
        maxPingsPerDay: 3,
        minPingIntervalMinutes: 90,
        carryoverEnabled: true,
      },
      update: {
        dailyTargetCount: 12,
        allowedWindowStart: "08:30",
        allowedWindowEnd: "20:30",
        maxPingsPerDay: 3,
      },
    });
  });

  it("uses current settings as today's target when no daily state exists", async () => {
    const repository = new PrismaUserRepository(
      fakePrisma({
        userFindUniqueOrThrow: async () => makeUser(),
        userSettingsFindUnique: async () => makeSettings({ dailyTargetCount: 15 }),
        dailyLearningStateFindUnique: async () => null,
        vocabularyItemCount: async () => 4,
      }),
    );

    await expect(repository.getTodaySummary("user_1", "2026-06-12")).resolves.toMatchObject({
      targetCount: 15,
      activeVocabularyCount: 4,
      exposedCount: 0,
      reviewedCount: 0,
      userStatus: "active",
    });
  });
});

function fakePrisma(overrides: {
  userFindUniqueOrThrow?: (input: unknown) => Promise<unknown>;
  userSettingsFindUnique?: (input: unknown) => Promise<unknown>;
  userSettingsUpsert?: (input: unknown) => Promise<unknown>;
  dailyLearningStateFindUnique?: (input: unknown) => Promise<unknown>;
  vocabularyItemCount?: (input: unknown) => Promise<number>;
}): PrismaClient {
  const prisma = {
    $transaction: async (input: Array<Promise<unknown>> | ((tx: PrismaClient) => Promise<unknown>)) =>
      typeof input === "function" ? input(prisma as unknown as PrismaClient) : Promise.all(input),
    user: {
      findUniqueOrThrow: overrides.userFindUniqueOrThrow ?? (async () => makeUser()),
    },
    userSettings: {
      findUnique: overrides.userSettingsFindUnique ?? (async () => makeSettings()),
      upsert: overrides.userSettingsUpsert ?? (async () => makeSettings()),
    },
    learningProfile: {
      findFirst: async () => null,
      updateMany: async () => ({ count: 1 }),
    },
    dailyLearningState: {
      findUnique: overrides.dailyLearningStateFindUnique ?? (async () => null),
    },
    vocabularyItem: {
      count: overrides.vocabularyItemCount ?? (async () => 0),
    },
  };
  return prisma as unknown as PrismaClient;
}

function makeUser() {
  return {
    id: "user_1",
    telegramUserId: "123",
    uiLanguage: "ko",
    timezone: "Asia/Seoul",
    status: "active",
    username: null,
    firstName: null,
  };
}

function makeSettings(
  input: {
    dailyTargetCount?: number;
    allowedWindowStart?: string;
    allowedWindowEnd?: string;
    maxPingsPerDay?: number;
  } = {},
) {
  return {
    userId: "user_1",
    dailyTargetCount: input.dailyTargetCount ?? 10,
    allowedWindowStart: input.allowedWindowStart ?? "09:00",
    allowedWindowEnd: input.allowedWindowEnd ?? "21:00",
    maxPingsPerDay: input.maxPingsPerDay ?? 2,
    minPingIntervalMinutes: 90,
    carryoverEnabled: true,
  };
}
