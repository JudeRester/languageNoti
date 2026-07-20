import { parseReviewCallback } from "./callback-data.js";
import {
  formatReviewQuestion,
  formatReviewReveal,
  formatReviewSummary,
  type ReviewMessage,
} from "./messages.js";
import type { ReviewService } from "./review-service.js";
import type { ReviewActionResult } from "./review-types.js";

export type ReviewCallbackHandlerInput = {
  data: string | undefined;
  telegramUserId?: string;
  messageDate: Date | null;
  service: ReviewService;
  accessChecker?: ReviewSessionAccessChecker;
};

export type ReviewSessionAccessChecker = {
  isSessionOwnedByTelegramUser(sessionId: string, telegramUserId: string): Promise<boolean>;
};

export type ReviewCallbackHandlerResult =
  | { handled: false }
  | {
      handled: true;
      callbackText: string;
      edit: ReviewMessage | { text: string };
    };

export async function handleReviewCallback(input: ReviewCallbackHandlerInput): Promise<ReviewCallbackHandlerResult> {
  if (!input.data) {
    return { handled: false };
  }

  const callback = parseReviewCallback(input.data);
  if (!callback) {
    return input.data.startsWith("rv:")
      ? staleResult("This review is no longer available.\nKeep going from the next notification.")
      : { handled: false };
  }

  if (input.accessChecker) {
    if (
      !input.telegramUserId ||
      !(await input.accessChecker.isSessionOwnedByTelegramUser(callback.sessionId, input.telegramUserId))
    ) {
      return staleResult("This review belongs to a different Telegram user.\nKeep going from your own notification.");
    }
  }

  if (callback.kind === "hint") {
    return formatActionResult(
      await input.service.showHint({ sessionId: callback.sessionId, sequence: callback.sequence }),
    );
  }
  if (callback.kind === "answer") {
    return formatActionResult(
      await input.service.answer({
        sessionId: callback.sessionId,
        sequence: callback.sequence,
        result: callback.result,
      }),
    );
  }
  if (callback.kind === "next") {
    return formatActionResult(
      await input.service.next({ sessionId: callback.sessionId, sequence: callback.sequence }),
    );
  }
  return formatActionResult(await input.service.abandon({ sessionId: callback.sessionId }));
}

function formatActionResult(result: ReviewActionResult): ReviewCallbackHandlerResult {
  if (result.status === "question") {
    return {
      handled: true,
      callbackText: "Next question.",
      edit: formatReviewQuestion(result.question),
    };
  }
  if (result.status === "reveal") {
    return {
      handled: true,
      callbackText: "Recall recorded.",
      edit: formatReviewReveal(result.reveal),
    };
  }
  if (result.status === "completed") {
    return {
      handled: true,
      callbackText: "Review recorded.",
      edit: { text: formatReviewSummary(result.summary) },
    };
  }
  return staleResult(result.message);
}

function staleResult(text: string): ReviewCallbackHandlerResult {
  return {
    handled: true,
    callbackText: "This review is stale.",
    edit: { text },
  };
}
