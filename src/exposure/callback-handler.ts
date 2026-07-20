import {
  formatReviewQuestion,
  formatReviewReveal,
  formatReviewSummary,
  type ReviewMessage,
} from "../review/messages.js";
import type { ReviewService } from "../review/review-service.js";
import { parseExposureCallback } from "./callback-data.js";
import type { ExposureReviewSource } from "./prisma-review-source.js";

const defaultExposureReviewCount = 3;

type TextMessage = {
  text: string;
};

export type ExposureCallbackHandlerInput = {
  data: string | undefined;
  telegramUserId: string;
  now: () => Date;
  reviewSource: ExposureReviewSource;
  reviewService: ReviewService;
};

export type ExposureCallbackHandlerResult =
  | {
      handled: false;
    }
  | {
      handled: true;
      callbackText: string;
      action: { kind: "edit"; message: ReviewMessage | TextMessage } | { kind: "reply"; message: ReviewMessage };
    };

export async function handleExposureCallback(input: ExposureCallbackHandlerInput): Promise<ExposureCallbackHandlerResult> {
  if (!input.data) {
    return { handled: false };
  }

  const callback = parseExposureCallback(input.data);
  if (!callback) {
    if (input.data.startsWith("ex:")) {
      return staleExposureResult();
    }
    return { handled: false };
  }

  if (callback.kind === "read") {
    const marked = await input.reviewSource.markBatchOpened(callback.batchId, input.telegramUserId, input.now());
    if (!marked) {
      return staleExposureResult();
    }

    return {
      handled: true,
      callbackText: "Marked as read.",
      action: {
        kind: "edit",
        message: {
          text: "Reading-only is enough for this ping.\nKeep going from the next notification.",
        },
      },
    };
  }

  const source = await input.reviewSource.getReviewItemsForBatch(callback.batchId, defaultExposureReviewCount, input.telegramUserId);
  if (!source || source.items.length === 0) {
    return {
      handled: true,
      callbackText: "No review items now.",
      action: {
        kind: "edit",
        message: {
          text: "There are no words to review from this ping.\nKeep going from the next notification.",
        },
      },
    };
  }

  const marked = await input.reviewSource.markBatchOpened(callback.batchId, input.telegramUserId, input.now());
  if (!marked) {
    return staleExposureResult();
  }

  return formatReviewActionResult(
    await input.reviewService.startSession({
      userId: source.userId,
      sourceExposureBatchId: callback.batchId,
      candidates: source.items,
      requestedCount: defaultExposureReviewCount,
    }),
  );
}

function formatReviewActionResult(result: Awaited<ReturnType<ReviewService["startSession"]>>): ExposureCallbackHandlerResult {
  if (result.status === "question") {
    return {
      handled: true,
      callbackText: "Starting a quick review.",
      action: { kind: "reply", message: formatReviewQuestion(result.question) },
    };
  }

  if (result.status === "completed") {
    return {
      handled: true,
      callbackText: "Review recorded.",
      action: {
        kind: "edit",
        message: {
          text: formatReviewSummary(result.summary),
        },
      },
    };
  }

  if (result.status === "reveal") {
    return {
      handled: true,
      callbackText: "Continuing your quick review.",
      action: { kind: "reply", message: formatReviewReveal(result.reveal) },
    };
  }

  return staleExposureResult(result.message);
}

function staleExposureResult(message = "This notification is no longer available.\nKeep going from the next ping."): ExposureCallbackHandlerResult {
  return {
    handled: true,
    callbackText: "This notification is stale.",
    action: {
      kind: "edit",
      message: { text: message },
    },
  };
}
