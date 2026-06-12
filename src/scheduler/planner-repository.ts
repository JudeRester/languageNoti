import type { ExposurePlan, PlannedExposureBatch } from "./planner.js";

export type PersistExposurePlanResult = {
  createdBatches: PlannedExposureBatch[];
  skippedExistingCount: number;
};

export type ExposurePlannerRepository = {
  persistExposurePlan(plan: ExposurePlan): Promise<PersistExposurePlanResult>;
};
