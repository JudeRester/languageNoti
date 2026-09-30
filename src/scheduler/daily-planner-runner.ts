import type { PrismaClient } from "@prisma/client";
import type { LearningProfileRecord, UserSettingsRecord, VocabularyItemRecord } from "../domain/types.js";
import {
  defaultAllowedWindowEnd,
  defaultAllowedWindowStart,
  defaultDailyTargetCount,
  defaultMaxPingsPerDay,
  defaultMinPingIntervalMinutes,
} from "../domain/defaults.js";
import { selectNextExposureCandidates } from "../carryover/priority-selector.js";
import type { ReviewSignal } from "../carryover/types.js";
import { getLocalDate, type LocalDate, type LocalTime } from "../time/local-date.js";
import { planExposureBatches, type ExposurePlan } from "./planner.js";
import type { ExposurePlannerRepository } from "./planner-repository.js";

export type ProfilePlanSnapshot = {
  learningProfile: LearningProfileRecord;
  vocabularyById: Record<string, VocabularyItemRecord>;
};

export type ProfileExposurePlan = ExposurePlan & {
  profileSnapshot?: ProfilePlanSnapshot;
};

export type DailyPlannerRunnerDependencies = {
  prisma: PrismaClient;
  repository: ExposurePlannerRepository;
  now: () => Date;
  /** Optional per-slot jitter (minutes). Default 0 keeps deterministic slots. */
  jitterMinutes?: number;
  /** Optional injectable random source (tests). Defaults to Math.random inside the planner. */
  random?: () => number;
  /**
   * Optional reference-corpus seeder. When set, before selecting candidates the
   * runner tops up a profile's studied vocabulary from the wordfreq-ordered
   * corpus so learners of a language with a corpus always have fresh words. Only
   * the words recorded here (i.e. about to be exposed) enter the vocabulary.
   */
  corpusSeeder?: {
    seedForPlanning(input: {
      userId: string;
      learningProfileId: string;
      targetLanguage: string;
      explanationLanguage: string;
      count: number;
    }): Promise<{ recorded: number }>;
  };
};

export type DailyPlannerRunResult = {
  checkedUserCount: number;
  plannedUserCount: number;
  createdBatchCount: number;
  skippedExistingBatchCount: number;
  plannedWordCount: number;
  excludedElapsedSlotCount: number;
  timeExhaustedUserCount: number;
};

type PlanningUser = Awaited<ReturnType<DailyExposurePlannerRunner["listPlanningUsers"]>>[number];
type PlanningProfile = NonNullable<PlanningUser["learningProfiles"]>[number];
type PlanningDailyStateInput = {
  userId: string;
  learningProfileId?: string;
  learningDate: LocalDate;
  targetCount: number;
  carryoverCount: number;
  backlogCount: number;
};

export class DailyExposurePlannerRunner {
  constructor(private readonly dependencies: DailyPlannerRunnerDependencies) {}

  async runOnce(): Promise<DailyPlannerRunResult> {
    const planningInstant = this.dependencies.now();
    const users = await this.listPlanningUsers();
    const result: DailyPlannerRunResult = {
      checkedUserCount: users.length,
      plannedUserCount: 0,
      createdBatchCount: 0,
      skippedExistingBatchCount: 0,
      plannedWordCount: 0,
      excludedElapsedSlotCount: 0,
      timeExhaustedUserCount: 0,
    };

    for (const user of users) {
      const learningDate = getLocalDate(planningInstant, user.timezone);
      const profile = await this.resolveProfileForDate(user, learningDate);

      // Reference-corpus top-up: record the next wordfreq-ranked corpus words as
      // studied vocabulary so learners always have fresh material. Only the words
      // recorded here enter the personal vocabulary; the full corpus stays a
      // reference. Failures never block planning.
      let seededVocabulary = profile
        ? profile.vocabulary
        : user.learningProfiles === undefined
          ? user.vocabulary
          : [];
      if (this.dependencies.corpusSeeder && profile) {
        const settingsForSeed = mapSettings(user, profile);
        // Base the top-up on how many UNEXPOSED (new) words are on hand, not the
        // total vocabulary. Otherwise a learner keeps re-seeing already-exposed
        // words once the total reaches the daily target. This guarantees a fresh
        // batch of the next wordfreq-ranked words is always available.
        const unexposedCount = seededVocabulary.filter((item) => !item.lastExposedAt).length;
        const shortfall = Math.max(0, settingsForSeed.dailyTargetCount - unexposedCount);
        if (shortfall > 0) {
          try {
            const { recorded } = await this.dependencies.corpusSeeder.seedForPlanning({
              userId: user.id,
              learningProfileId: profile.id,
              targetLanguage: profile.targetLanguage,
              explanationLanguage: profile.explanationLanguage,
              count: shortfall,
            });
            if (recorded > 0) {
              seededVocabulary = await this.dependencies.prisma.vocabularyItem.findMany({
                where: { userId: user.id, learningProfileId: profile.id, status: "active" },
                orderBy: [{ lastExposedAt: "asc" }, { createdAt: "asc" }, { id: "asc" }],
              });
            }
          } catch {
            // Corpus seeding is best-effort; planning proceeds with what exists.
          }
        }
      }
      const vocabulary = seededVocabulary;
      if (vocabulary.length === 0) continue;

      const settings = mapSettings(user, profile);
      const reviewSignals = settings.carryoverEnabled
        ? await this.listReviewSignals(user.id, settings.dailyTargetCount * 2, profile?.id)
        : [];
      const prioritySelection = selectNextExposureCandidates({
        dailyTargetCount: settings.dailyTargetCount,
        carryoverItems: [],
        reviewSignals,
        vocabulary: vocabulary.map((item) => ({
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
      const basePlan = planExposureBatches({
        userId: user.id,
        timezone: user.timezone,
        learningDate,
        planningInstant,
        settings,
        ...(this.dependencies.jitterMinutes !== undefined
          ? { jitterMinutes: this.dependencies.jitterMinutes }
          : {}),
        ...(this.dependencies.random !== undefined ? { random: this.dependencies.random } : {}),
        candidates: prioritySelection.candidates.map((item) => ({
          id: item.id,
          term: item.term,
          meaning: item.meaning,
        })),
      });
      const plan: ProfileExposurePlan = profile
        ? {
            ...basePlan,
            batches: basePlan.batches.map((batch) => ({
              ...batch,
              idempotencyKey: `exposure:${profile.id}:r${profile.revision}:${learningDate}:${batch.sequence}`,
            })),
            profileSnapshot: {
              learningProfile: mapLearningProfile(profile),
              vocabularyById: Object.fromEntries(vocabulary.map((item) => [item.id, mapVocabulary(item)])),
            },
          }
        : basePlan;

      const planningState = {
        userId: user.id,
        ...(profile ? { learningProfileId: profile.id } : {}),
        learningDate: plan.learningDate,
        targetCount: settings.dailyTargetCount,
        carryoverCount: prioritySelection.activeCarryoverCount + plan.carryoverCandidateCount,
        backlogCount: prioritySelection.backlogCount + plan.backlogCandidates.length,
      };
      result.excludedElapsedSlotCount += plan.diagnostics.elapsedSlotCount;
      const timeExhausted = plan.diagnostics.reasons.includes("no_future_slots");
      const existingPlan = await this.getExistingPlanSummary(user.id, profile, learningDate);
      if (existingPlan.batchCount > 0) {
        await this.ensurePlanningDailyState({
          ...planningState,
          carryoverCount:
            prioritySelection.activeCarryoverCount +
            Math.max(0, prioritySelection.candidates.length - existingPlan.itemCount),
        });
        result.skippedExistingBatchCount += existingPlan.batchCount;
        continue;
      }

      if (plan.batches.length === 0) {
        await this.ensurePlanningDailyState(planningState);
        if (timeExhausted) {
          result.timeExhaustedUserCount += 1;
        }
        continue;
      }

      const persisted = await this.dependencies.repository.persistExposurePlan(plan);
      if (persisted.skippedExistingCount > 0) {
        const recoveredPlan = await this.getExistingPlanSummary(user.id, profile, learningDate);
        if (recoveredPlan.batchCount === 0) {
          throw new Error("Planner repository reported existing batches but no matching persisted plan was found.");
        }
        await this.ensurePlanningDailyState({
          ...planningState,
          carryoverCount:
            prioritySelection.activeCarryoverCount +
            Math.max(0, prioritySelection.candidates.length - recoveredPlan.itemCount),
        });
      } else {
        await this.upsertPlanningDailyState(planningState);
      }
      result.plannedUserCount += 1;
      result.createdBatchCount += persisted.createdBatches.length;
      result.skippedExistingBatchCount += persisted.skippedExistingCount;
      result.plannedWordCount += persisted.createdBatches.reduce((sum, batch) => sum + batch.items.length, 0);
    }
    return result;
  }

  private async getExistingPlanSummary(
    userId: string,
    profile: PlanningProfile | null,
    learningDate: LocalDate,
  ): Promise<{ batchCount: number; itemCount: number }> {
    const summary = await this.dependencies.prisma.exposureBatch.aggregate({
      where: {
        userId,
        learningDate: localDateToDbDate(learningDate),
        ...(profile
          ? { learningProfileId: profile.id, profileRevision: profile.revision }
          : { learningProfileId: null }),
      },
      _count: { _all: true },
      _sum: { itemCount: true },
    });
    return {
      batchCount: summary._count._all,
      itemCount: summary._sum.itemCount ?? 0,
    };
  }

  async listPlanningUsers() {
    return this.dependencies.prisma.user.findMany({
      where: { status: "active" },
      include: {
        settings: true,
        learningProfiles: {
          where: { status: { in: ["active", "paused"] } },
          include: {
            vocabulary: {
              where: { status: "active" },
              orderBy: [{ lastExposedAt: "asc" }, { createdAt: "asc" }, { id: "asc" }],
            },
          },
          orderBy: [{ scheduledActivationOn: "desc" }, { updatedAt: "desc" }],
        },
        vocabulary: {
          where: { status: "active" },
          orderBy: [{ lastExposedAt: "asc" }, { createdAt: "asc" }, { id: "asc" }],
        },
      },
      orderBy: { id: "asc" },
    });
  }

  async listReviewSignals(userId: string, take: number, learningProfileId?: string): Promise<ReviewSignal[]> {
    const answers = await this.dependencies.prisma.reviewAnswer.findMany({
      where: {
        reviewSession: { userId, ...(learningProfileId ? { learningProfileId } : {}) },
        result: { in: ["unsure", "unknown"] },
        vocabularyItem: { status: "active", ...(learningProfileId ? { learningProfileId } : {}) },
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

  async upsertPlanningDailyState(input: PlanningDailyStateInput): Promise<void> {
    await this.writePlanningDailyState(input, true);
  }

  private async ensurePlanningDailyState(input: PlanningDailyStateInput): Promise<void> {
    await this.writePlanningDailyState(input, false);
  }

  private async writePlanningDailyState(input: PlanningDailyStateInput, overwrite: boolean): Promise<void> {
    const learningDate = localDateToDbDate(input.learningDate);
    await this.dependencies.prisma.dailyLearningState.upsert({
      where: input.learningProfileId
        ? { learningProfileId_learningDate: { learningProfileId: input.learningProfileId, learningDate } }
        : { userId_learningDate: { userId: input.userId, learningDate } },
      create: {
        userId: input.userId,
        ...(input.learningProfileId ? { learningProfileId: input.learningProfileId } : {}),
        learningDate,
        targetCount: input.targetCount,
        exposedCount: 0,
        reviewedCount: 0,
        carryoverCount: input.carryoverCount,
        backlogCount: input.backlogCount,
      },
      update: overwrite
        ? {
            targetCount: input.targetCount,
            carryoverCount: input.carryoverCount,
            backlogCount: input.backlogCount,
          }
        : {},
    });
  }

  private async resolveProfileForDate(user: PlanningUser, learningDate: LocalDate): Promise<PlanningProfile | null> {
    if (user.learningProfiles === undefined) return null;
    const dueInSnapshot = user.learningProfiles.some(
      (profile) =>
        profile.status === "paused" &&
        profile.scheduledActivationOn !== null &&
        profile.scheduledActivationOn <= localDateToDbDate(learningDate),
    );
    if (!dueInSnapshot) {
      return user.learningProfiles.find((profile) => profile.status === "active") ?? null;
    }
    const activated = await this.dependencies.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id} FOR UPDATE`;
      const due = await tx.learningProfile.findFirst({
        where: {
          userId: user.id,
          status: "paused",
          scheduledActivationOn: { lte: localDateToDbDate(learningDate) },
        },
        orderBy: [{ scheduledActivationOn: "desc" }, { updatedAt: "desc" }],
      });
      if (!due) {
        return tx.learningProfile.findFirst({
          where: { userId: user.id, status: "active" },
          include: {
            vocabulary: {
              where: { status: "active" },
              orderBy: [{ lastExposedAt: "asc" }, { createdAt: "asc" }, { id: "asc" }],
            },
          },
        });
      }
      await tx.learningProfile.updateMany({
        where: { userId: user.id, status: "active" },
        data: { status: "paused" },
      });
      const active = await tx.learningProfile.update({
        where: { id: due.id },
        data: { status: "active", scheduledActivationOn: null, revision: { increment: 1 } },
        include: {
          vocabulary: {
            where: { status: "active" },
            orderBy: [{ lastExposedAt: "asc" }, { createdAt: "asc" }, { id: "asc" }],
          },
        },
      });
      await tx.exposureBatch.updateMany({
        where: {
          userId: user.id,
          status: "scheduled",
          learningDate: { gte: localDateToDbDate(learningDate) },
          learningProfileId: { not: due.id },
        },
        data: { status: "skipped", lastError: "profile_changed" },
      });
      return active;
    });
    return activated as PlanningProfile | null;
  }
}

function mapSettings(user: PlanningUser, profile: PlanningProfile | null): UserSettingsRecord {
  return {
    userId: user.id,
    dailyTargetCount: profile?.dailyTargetCount ?? user.settings?.dailyTargetCount ?? defaultDailyTargetCount,
    allowedWindowStart: (user.settings?.allowedWindowStart ?? defaultAllowedWindowStart) as LocalTime,
    allowedWindowEnd: (user.settings?.allowedWindowEnd ?? defaultAllowedWindowEnd) as LocalTime,
    maxPingsPerDay: user.settings?.maxPingsPerDay ?? defaultMaxPingsPerDay,
    minPingIntervalMinutes: user.settings?.minPingIntervalMinutes ?? defaultMinPingIntervalMinutes,
    carryoverEnabled: profile?.carryoverEnabled ?? user.settings?.carryoverEnabled ?? true,
    batchSizeOverride: user.settings?.batchSizeOverride ?? null,
    reviewCount: user.settings?.reviewCount ?? 3,
  };
}

function mapLearningProfile(profile: PlanningProfile): LearningProfileRecord {
  return {
    id: profile.id,
    userId: profile.userId,
    targetLanguage: profile.targetLanguage,
    explanationLanguage: profile.explanationLanguage,
    fallbackLanguage: profile.fallbackLanguage,
    fallbackOptIn: profile.fallbackOptIn,
    revision: profile.revision,
    dailyTargetCount: profile.dailyTargetCount,
    carryoverEnabled: profile.carryoverEnabled,
    scheduledActivationOn: profile.scheduledActivationOn
      ? (profile.scheduledActivationOn.toISOString().slice(0, 10) as LocalDate)
      : null,
    status: profile.status,
  };
}

function mapVocabulary(item: PlanningProfile["vocabulary"][number]): VocabularyItemRecord {
  return {
    id: item.id,
    userId: item.userId,
    learningProfileId: item.learningProfileId,
    term: item.term,
    normalizedTerm: item.normalizedTerm,
    meaning: item.meaning,
    meaningLanguage: item.meaningLanguage,
    article: item.article,
    exampleText: item.exampleText,
    exampleLanguage: item.exampleLanguage,
    sourceType: item.sourceType,
    identityType: item.identityType,
    identityKey: item.identityKey,
    corpusReleaseId: item.corpusReleaseId,
    corpusSenseId: item.corpusSenseId,
    selectedGlossId: item.selectedGlossId,
    status: item.status,
  };
}

function localDateToDbDate(date: LocalDate): Date {
  return new Date(`${date}T00:00:00.000Z`);
}
