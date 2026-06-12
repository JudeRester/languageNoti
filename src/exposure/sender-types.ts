import type { PlannedExposureBatch } from "../scheduler/planner.js";
import type { TelegramSendFailureReason } from "../telegram/send-wrapper.js";

export type ExposureBatchStatus = "scheduled" | "sending" | "sent" | "skipped" | "failed";

export type SendableExposureBatch = PlannedExposureBatch & {
  id: string;
  userId: string;
  chatId: string | number;
  status: ExposureBatchStatus;
  attemptCount: number;
  userStatus: "active" | "paused" | "blocked";
  lockOwner?: string;
};

export type ExposureSendSuccessRecord = {
  batchId: string;
  lockOwner: string;
  telegramMessageId: string;
  sentAt: Date;
};

export type ExposureSendFailureRecord = {
  batchId: string;
  lockOwner: string;
  reason: TelegramSendFailureReason;
  error: string;
  failedAt: Date;
  retryAfterSeconds?: number;
};

export type ExposureSendOutcome =
  | {
      status: "sent";
      batchId: string;
      telegramMessageId: string;
    }
  | {
      status: "failed";
      batchId: string;
      reason: TelegramSendFailureReason;
      error: string;
    }
  | {
      status: "sent_unrecorded";
      batchId: string;
      telegramMessageId: string;
      error: string;
    }
  | {
      status: "failed_unrecorded";
      batchId: string;
      reason: TelegramSendFailureReason;
      error: string;
      recordError: string;
    }
  | {
      status: "no_due_batch";
    };
