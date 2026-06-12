import type { PrismaClient } from "@prisma/client";
import type { UserSettingsRecord } from "../domain/types.js";
import {
  defaultAllowedWindowEnd,
  defaultAllowedWindowStart,
  defaultDailyTargetCount,
  defaultMaxPingsPerDay,
  defaultMinPingIntervalMinutes,
} from "../domain/defaults.js";
import { selectNextExposureCandidates } from "../carryover/priority-selector.js";
import type { ReviewSignal } from "../carryover/types.js";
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
      const reviewSignals = settings.carryoverEnabled ? await this.listReviewSignals(user.id, settings.dailyTargetCount * 2) : [];
      const prioritySelection = selectNextExposureCandidates({
        dailyTargetCount: settings.dailyTargetCount,
        carryoverItems: [],
        reviewSignals,
        vocabulary: user.vocabulary.map((item) => ({
          id: item.id,
          term: item.term,
          meaning: item.meaning,
          status: item.status,
          lastExposedAt: item.lastExposedAt,
          createdAt: item.createdAt,
          exposureCount: item.exposureCount,
          mistakeCount: item.mistakeCount,
        })),
      });
      const plan = planExposureBatches({
        userId: user.id,
        timezone: user.timezone,
        learningDate: getLocalDate(this.dependencies.now(), user.timezone),
        settings,
        candidates: prioritySelection.candidates.map((item) => ({
          id: item.id,
          term: item.term,
          meaning: item.meaning,
        })),
      });
      await this.upsertPlanningDailyState({
        userId: user.id,
        learningDate: plan.learningDate,
        targetCount: settings.dailyTargetCount,
        carryoverCount: prioritySelection.activeCarryoverCount + plan.carryoverCandidateCount,
        backlogCount: prioritySelection.backlogCount + plan.backlogCandidates.length,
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

  async listReviewSignals(userId: string, take: number): Promise<ReviewSignal[]> {
    const answers = await this.dependencies.prisma.reviewAnswer.findMany({
      where: {
        reviewSession: {
          userId,
        },
        result: {
          in: ["unsure", "unknown"],
        },
        vocabularyItem: {
          status: "active",
        },
      },
      orderBy: [{ answeredAt: "desc" }, { vocabularyItemId: "asc" }],
      take,
    });

    const latestByVocabularyId = new Map<string, ReviewSignal>();
    for (const answer of answers) {
      if (!latestByVocabularyId.has(answer.vocabularyItemId)) {
        latestByVocabularyId.set(answer.vocabularyItemId, {
          vocabularyItemId: answer.vocabularyItemId,
          result: answer.result,
          answeredAt: answer.answeredAt,
        });
      }
    }

    return [...latestByVocabularyId.values()];
  }

  async upsertPlanningDailyState(input: {
    userId: string;
    learningDate: string;
    targetCount: number;
    carryoverCount: number;
    backlogCount: number;
  }): Promise<void> {
    await this.dependencies.prisma.dailyLearningState.upsert({
      where: {
        userId_learningDate: {
          userId: input.userId,
          learningDate: localDateToDbDate(input.learningDate),
        },
      },
      create: {
        userId: input.userId,
        learningDate: localDateToDbDate(input.learningDate),
        targetCount: input.targetCount,
        exposedCount: 0,
        reviewedCount: 0,
        carryoverCount: input.carryoverCount,
        backlogCount: input.backlogCount,
      },
      update: {
        targetCount: input.targetCount,
        carryoverCount: input.carryoverCount,
        backlogCount: input.backlogCount,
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

function localDateToDbDate(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`);
}
