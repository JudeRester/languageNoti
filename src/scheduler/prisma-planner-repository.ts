import type { PrismaClient } from "@prisma/client";
import type { ExposurePlan, PlannedExposureBatch } from "./planner.js";
import type { ExposurePlannerRepository, PersistExposurePlanResult } from "./planner-repository.js";
import type { ProfileExposurePlan } from "./daily-planner-runner.js";

export class PrismaExposurePlannerRepository implements ExposurePlannerRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async persistExposurePlan(plan: ExposurePlan): Promise<PersistExposurePlanResult> {
    const createdBatches: PlannedExposureBatch[] = [];
    let skippedExistingCount = 0;

    for (const batch of plan.batches) {
      const created = await this.createBatch(plan, batch);
      if (created) {
        createdBatches.push(batch);
      } else {
        skippedExistingCount += 1;
      }
    }

    return {
      createdBatches,
      skippedExistingCount,
    };
  }

  private async createBatch(plan: ExposurePlan, batch: PlannedExposureBatch): Promise<boolean> {
    const snapshot = (plan as ProfileExposurePlan).profileSnapshot;
    try {
      await this.prisma.exposureBatch.create({
        data: {
          userId: plan.userId,
          ...(snapshot
            ? {
                learningProfileId: snapshot.learningProfile.id,
                profileRevision: snapshot.learningProfile.revision,
                planSequence: batch.sequence,
                targetLanguageSnapshot: snapshot.learningProfile.targetLanguage,
                explanationLanguageSnapshot: snapshot.learningProfile.explanationLanguage,
                fallbackLanguageSnapshot: snapshot.learningProfile.fallbackLanguage,
                fallbackOptInSnapshot: snapshot.learningProfile.fallbackOptIn,
              }
            : {}),
          learningDate: localDateToDbDate(plan.learningDate),
          scheduledFor: batch.scheduledFor,
          scheduledLocalTime: batch.scheduledLocalTime,
          plannedAllowedWindowStart: plan.policySnapshot.allowedWindowStart,
          plannedAllowedWindowEnd: plan.policySnapshot.allowedWindowEnd,
          plannedMaxPingsPerDay: plan.policySnapshot.maxPingsPerDay,
          idempotencyKey: batch.idempotencyKey,
          status: "scheduled",
          itemCount: batch.items.length,
          items: {
            create: batch.items.map((item, index) => {
              const vocabulary = snapshot?.vocabularyById[item.id];
              return {
                userId: plan.userId,
                vocabularyItemId: item.id,
                sequence: index + 1,
                source: "scheduled" as const,
                termSnapshot: item.term,
                meaningSnapshot: item.meaning,
                ...(vocabulary
                  ? {
                      sourceTypeSnapshot: vocabulary.sourceType,
                      meaningLanguageSnapshot: vocabulary.meaningLanguage,
                      corpusReleaseIdSnapshot: vocabulary.corpusReleaseId,
                      corpusSenseIdSnapshot: vocabulary.corpusSenseId,
                      selectedGlossIdSnapshot: vocabulary.selectedGlossId,
                      displaySnapshot: {
                        term: item.term,
                        meaning: item.meaning,
                        ...(vocabulary.article ? { article: vocabulary.article } : {}),
                        ...(vocabulary.exampleText ? { example: vocabulary.exampleText } : {}),
                        targetLanguage: snapshot.learningProfile.targetLanguage,
                        explanationLanguage: snapshot.learningProfile.explanationLanguage,
                      },
                      rendererVersion: "exposure-v2",
                    }
                  : {}),
              };
            }),
          },
        },
      });
      return true;
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        const existing = await this.prisma.exposureBatch.findUnique({
          where: {
            idempotencyKey: batch.idempotencyKey,
          },
          select: {
            id: true,
          },
        });
        if (existing) {
          return false;
        }
      }
      throw error;
    }
  }
}

function localDateToDbDate(date: string): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}
