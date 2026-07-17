import type { PrismaClient } from "@prisma/client";
import type { ExposurePlan, PlannedExposureBatch } from "./planner.js";
import type { ExposurePlannerRepository, PersistExposurePlanResult } from "./planner-repository.js";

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
    try {
      await this.prisma.exposureBatch.create({
        data: {
          userId: plan.userId,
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
            create: batch.items.map((item, index) => ({
              userId: plan.userId,
              vocabularyItemId: item.id,
              sequence: index + 1,
              source: "scheduled",
              termSnapshot: item.term,
              meaningSnapshot: item.meaning,
            })),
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
