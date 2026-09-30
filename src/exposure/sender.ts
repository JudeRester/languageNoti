import { formatExposureMessage } from "./message.js";
import type { ExposureSenderRepository } from "./sender-repository.js";
import type { ExposureSendOutcome } from "./sender-types.js";
import { sendTelegramMessage, type TelegramApiLike } from "../telegram/send-wrapper.js";

export type ExposureSenderDependencies = {
  repository: ExposureSenderRepository;
  telegram: TelegramApiLike;
  lockOwner: string;
  now: () => Date;
};

export class ExposureSender {
  constructor(private readonly dependencies: ExposureSenderDependencies) {}

  async sendNextDueBatch(): Promise<ExposureSendOutcome> {
    const now = this.dependencies.now();
    const batch = await this.dependencies.repository.claimNextDueBatch(now, this.dependencies.lockOwner);
    if (!batch) {
      return { status: "no_due_batch" };
    }

    const message = formatExposureMessage({
      items: batch.items,
      reviewCallbackData: `ex:r:${batch.id}`,
      readOnlyCallbackData: `ex:read:${batch.id}`,
      ...(batch.reviewCount !== undefined ? { reviewCount: batch.reviewCount } : {}),
    });

    const result = await sendTelegramMessage(this.dependencies.telegram, {
      chatId: batch.chatId,
      text: message.text,
      replyMarkup: message.replyMarkup,
    });

    if (result.ok) {
      const recorded = await this.dependencies.repository.markBatchSent({
        batchId: batch.id,
        lockOwner: this.dependencies.lockOwner,
        telegramMessageId: result.telegramMessageId,
        sentAt: now,
      });
      if (!recorded) {
        return {
          status: "sent_unrecorded",
          batchId: batch.id,
          telegramMessageId: result.telegramMessageId,
          error: "Telegram send succeeded but the sent state was not recorded.",
        };
      }
      return {
        status: "sent",
        batchId: batch.id,
        telegramMessageId: result.telegramMessageId,
      };
    }

    const recorded = await this.dependencies.repository.markBatchFailed({
      batchId: batch.id,
      lockOwner: this.dependencies.lockOwner,
      reason: result.reason,
      error: result.error,
      failedAt: now,
      ...(result.retryAfterSeconds !== undefined ? { retryAfterSeconds: result.retryAfterSeconds } : {}),
    });
    if (!recorded) {
      return {
        status: "failed_unrecorded",
        batchId: batch.id,
        reason: result.reason,
        error: result.error,
        recordError: "Telegram send failed but the failed state was not recorded.",
      };
    }

    return {
      status: "failed",
      batchId: batch.id,
      reason: result.reason,
      error: result.error,
    };
  }
}
