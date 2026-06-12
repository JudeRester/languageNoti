import type { ExposureSendFailureRecord, ExposureSendSuccessRecord, SendableExposureBatch } from "./sender-types.js";

export type ExposureSenderRepository = {
  claimNextDueBatch(now: Date, lockOwner: string): Promise<SendableExposureBatch | null>;
  markBatchSent(record: ExposureSendSuccessRecord): Promise<boolean>;
  markBatchFailed(record: ExposureSendFailureRecord): Promise<boolean>;
};
