import type { PlannedExposureBatch } from "../scheduler/planner.js";
import type { ExposureSendFailureRecord, ExposureSendSuccessRecord, SendableExposureBatch } from "./sender-types.js";
import type { ExposureSenderRepository } from "./sender-repository.js";

export class InMemoryExposureSenderRepository implements ExposureSenderRepository {
  private batches = new Map<string, SendableExposureBatch & { lastError?: string; telegramMessageId?: string }>();

  addPlannedBatch(batch: PlannedExposureBatch & { id: string; userId: string; chatId: string | number; userStatus?: "active" | "paused" | "blocked" }): void {
    this.batches.set(batch.id, {
      ...batch,
      status: "scheduled",
      attemptCount: 0,
      userStatus: batch.userStatus ?? "active",
    });
  }

  async claimNextDueBatch(now: Date, lockOwner: string): Promise<SendableExposureBatch | null> {
    const dueBatch = [...this.batches.values()]
      .filter(
        (batch) =>
          batch.status === "scheduled" &&
          batch.userStatus === "active" &&
          batch.scheduledFor.getTime() <= now.getTime(),
      )
      .sort((a, b) => a.scheduledFor.getTime() - b.scheduledFor.getTime())[0];

    if (!dueBatch) {
      return null;
    }

    const claimed = {
      ...dueBatch,
      status: "sending" as const,
      attemptCount: dueBatch.attemptCount + 1,
      lockOwner,
    };
    this.batches.set(dueBatch.id, claimed);
    return claimed;
  }

  async markBatchSent(record: ExposureSendSuccessRecord): Promise<boolean> {
    const batch = this.requireBatch(record.batchId);
    if (batch.status !== "sending" || batch.lockOwner !== record.lockOwner) {
      return false;
    }
    const { lockOwner: _lockOwner, ...unlockedBatch } = batch;
    this.batches.set(record.batchId, {
      ...unlockedBatch,
      status: "sent",
      telegramMessageId: record.telegramMessageId,
    });
    return true;
  }

  async markBatchFailed(record: ExposureSendFailureRecord): Promise<boolean> {
    const batch = this.requireBatch(record.batchId);
    if (batch.status !== "sending" || batch.lockOwner !== record.lockOwner) {
      return false;
    }
    const { lockOwner: _lockOwner, ...unlockedBatch } = batch;
    this.batches.set(record.batchId, {
      ...unlockedBatch,
      status: "failed",
      lastError: `${record.reason}: ${record.error}`,
    });
    return true;
  }

  getBatch(batchId: string): (SendableExposureBatch & { lastError?: string; telegramMessageId?: string }) | undefined {
    return this.batches.get(batchId);
  }

  private requireBatch(batchId: string): SendableExposureBatch & { lastError?: string; telegramMessageId?: string } {
    const batch = this.batches.get(batchId);
    if (!batch) {
      throw new Error(`Exposure batch not found: ${batchId}`);
    }
    return batch;
  }
}
