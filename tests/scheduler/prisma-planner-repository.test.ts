import type { PrismaClient } from "@prisma/client";
import { describe, expect, it } from "vitest";
import type { ExposurePlan } from "../../src/scheduler/planner.js";
import { PrismaExposurePlannerRepository } from "../../src/scheduler/prisma-planner-repository.js";

describe("PrismaExposurePlannerRepository", () => {
  it("creates exposure batches with planned item snapshots", async () => {
    const createCalls: unknown[] = [];
    const repository = new PrismaExposurePlannerRepository(
      fakePrisma({
        create: async (input) => {
          createCalls.push(input);
          return {};
        },
      }),
    );

    const result = await repository.persistExposurePlan(makePlan());

    expect(result.createdBatches).toHaveLength(1);
    expect(result.skippedExistingCount).toBe(0);
    expect(createCalls).toHaveLength(1);
    expect(createCalls[0]).toMatchObject({
      data: {
        userId: "user_1",
        learningDate: new Date("2026-06-12T00:00:00.000Z"),
        scheduledFor: new Date("2026-06-12T00:00:00.000Z"),
        plannedAllowedWindowStart: "09:00",
        plannedAllowedWindowEnd: "21:00",
        plannedMaxPingsPerDay: 2,
        idempotencyKey: "exposure:user_1:2026-06-12:1",
        status: "scheduled",
        itemCount: 2,
        items: {
          create: [
            {
              userId: "user_1",
              vocabularyItemId: "vocab_1",
              sequence: 1,
              source: "scheduled",
              termSnapshot: "word1",
              meaningSnapshot: "meaning1",
            },
            {
              userId: "user_1",
              vocabularyItemId: "vocab_2",
              sequence: 2,
              source: "scheduled",
              termSnapshot: "word2",
              meaningSnapshot: "meaning2",
            },
          ],
        },
      },
    });
  });

  it("skips existing batches by idempotency key", async () => {
    const repository = new PrismaExposurePlannerRepository(
      fakePrisma({
        create: async () => {
          throw { code: "P2002" };
        },
        findUnique: async () => ({ id: "batch_1" }),
      }),
    );

    const result = await repository.persistExposurePlan(makePlan());

    expect(result.createdBatches).toEqual([]);
    expect(result.skippedExistingCount).toBe(1);
  });

  it("throws unique errors that do not resolve to an existing idempotency key", async () => {
    const repository = new PrismaExposurePlannerRepository(
      fakePrisma({
        create: async () => {
          throw { code: "P2002" };
        },
        findUnique: async () => null,
      }),
    );

    await expect(repository.persistExposurePlan(makePlan())).rejects.toMatchObject({ code: "P2002" });
  });
});

function fakePrisma(overrides: {
  create?: (input: unknown) => Promise<unknown>;
  findUnique?: (input: unknown) => Promise<unknown>;
}): PrismaClient {
  return {
    exposureBatch: {
      create: overrides.create ?? (async () => ({})),
      findUnique: overrides.findUnique ?? (async () => null),
    },
  } as unknown as PrismaClient;
}

function makePlan(): ExposurePlan {
  return {
    userId: "user_1",
    learningDate: "2026-06-12",
    policySnapshot: {
      allowedWindowStart: "09:00",
      allowedWindowEnd: "21:00",
      maxPingsPerDay: 2,
    },
    batchSize: 2,
    plannedCount: 2,
    carryoverCandidateCount: 0,
    carryoverCandidates: [],
    backlogCandidates: [],
    diagnostics: {
      requestedTargetCount: 2,
      availableCandidateCount: 2,
      configuredSlotCount: 1,
      elapsedSlotCount: 0,
      effectivePingCount: 1,
      capacityWordCount: 2,
      reasons: [],
    },
    batches: [
      {
        sequence: 1,
        idempotencyKey: "exposure:user_1:2026-06-12:1",
        learningDate: "2026-06-12",
        scheduledFor: new Date("2026-06-12T00:00:00.000Z"),
        scheduledLocalTime: "09:00",
        items: [
          { id: "vocab_1", term: "word1", meaning: "meaning1" },
          { id: "vocab_2", term: "word2", meaning: "meaning2" },
        ],
      },
    ],
  };
}
