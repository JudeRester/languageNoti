import type { ExposurePlan, PlannedExposureBatch } from "./planner.js";
import type { ExposurePlannerRepository, PersistExposurePlanResult } from "./planner-repository.js";

export class InMemoryExposurePlannerRepository implements ExposurePlannerRepository {
  private batchesByIdempotencyKey = new Map<string, PlannedExposureBatch>();

  async persistExposurePlan(plan: ExposurePlan): Promise<PersistExposurePlanResult> {
    const createdBatches: PlannedExposureBatch[] = [];
    let skippedExistingCount = 0;

    for (const batch of plan.batches) {
      if (this.batchesByIdempotencyKey.has(batch.idempotencyKey)) {
        skippedExistingCount += 1;
        continue;
      }

      this.batchesByIdempotencyKey.set(batch.idempotencyKey, batch);
      createdBatches.push(batch);
    }

    return { createdBatches, skippedExistingCount };
  }

  count(): number {
    return this.batchesByIdempotencyKey.size;
  }
}
