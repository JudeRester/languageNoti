import type { PrismaClient } from "@prisma/client";
import type { UserSettingsRecord } from "../domain/types.js";
import {
  defaultAllowedWindowEnd,
  defaultAllowedWindowStart,
  defaultDailyTargetCount,
  defaultMaxPingsPerDay,
  defaultMinPingIntervalMinutes,
} from "../domain/defaults.js";
import { getLocalDate, type LocalTime } from "../time/local-date.js";
import { planExposureBatches } from "./planner.js";
import type { ExposurePlannerRepository } from "./planner-repository.js";

export type DailyPlannerRunnerDependencies = {
  prisma: PrismaClient;
  repository: ExposurePlannerRepository;
  now: () => Date;
};

export type DailyPlannerRunResult = {
  checkedUserCount: number;
  plannedUserCount: number;
  createdBatchCount: number;
  skippedExistingBatchCount: number;
  plannedWordCount: number;
};

type PlanningUser = Awaited<ReturnType<DailyExposurePlannerRunner["listPlanningUsers"]>>[number];

export class DailyExposurePlannerRunner {
  constructor(private readonly dependencies: DailyPlannerRunnerDependencies) {}

  async runOnce(): Promise<DailyPlannerRunResult> {
    const users = await this.listPlanningUsers();
    const result: DailyPlannerRunResult = {
      checkedUserCount: users.length,
      plannedUserCount: 0,
      createdBatchCount: 0,
      skippedExistingBatchCount: 0,
      plannedWordCount: 0,
    };

    for (const user of users) {
      if (user.vocabulary.length === 0) {
        continue;
      }

      const settings = mapSettings(user);
      const plan = planExposureBatches({
        userId: user.id,
        timezone: user.timezone,
        learningDate: getLocalDate(this.dependencies.now(), user.timezone),
        settings,
        candidates: user.vocabulary.map((item) => ({
          id: item.id,
          term: item.term,
          meaning: item.meaning,
        })),
      });
      if (plan.batches.length === 0) {
        continue;
      }

      const persisted = await this.dependencies.repository.persistExposurePlan(plan);
      result.plannedUserCount += 1;
      result.createdBatchCount += persisted.createdBatches.length;
      result.skippedExistingBatchCount += persisted.skippedExistingCount;
      result.plannedWordCount += persisted.createdBatches.reduce((sum, batch) => sum + batch.items.length, 0);
    }

    return result;
  }

  async listPlanningUsers() {
    return this.dependencies.prisma.user.findMany({
      where: {
        status: "active",
      },
      include: {
        settings: true,
        vocabulary: {
          where: {
            status: "active",
          },
          orderBy: [{ lastExposedAt: "asc" }, { createdAt: "asc" }, { id: "asc" }],
        },
      },
      orderBy: {
        id: "asc",
      },
    });
  }
}

function mapSettings(user: PlanningUser): UserSettingsRecord {
  return {
    userId: user.id,
    dailyTargetCount: user.settings?.dailyTargetCount ?? defaultDailyTargetCount,
    allowedWindowStart: (user.settings?.allowedWindowStart ?? defaultAllowedWindowStart) as LocalTime,
    allowedWindowEnd: (user.settings?.allowedWindowEnd ?? defaultAllowedWindowEnd) as LocalTime,
    maxPingsPerDay: user.settings?.maxPingsPerDay ?? defaultMaxPingsPerDay,
    minPingIntervalMinutes: user.settings?.minPingIntervalMinutes ?? defaultMinPingIntervalMinutes,
    carryoverEnabled: user.settings?.carryoverEnabled ?? true,
  };
}
