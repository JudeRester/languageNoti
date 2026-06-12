import { parseReviewCallback } from "./callback-data.js";
import { formatReviewQuestion, formatReviewSummary, type ReviewMessage } from "./messages.js";
import type { ReviewService } from "./review-service.js";

export type ReviewCallbackHandlerInput = {
  data: string | undefined;
  messageDate: Date | null;
  service: ReviewService;
};

export type ReviewCallbackHandlerResult =
  | {
      handled: false;
    }
  | {
      handled: true;
      callbackText: string;
      edit: ReviewMessage | { text: string; replyMarkup?: undefined };
    };

export async function handleReviewCallback(input: ReviewCallbackHandlerInput): Promise<ReviewCallbackHandlerResult> {
  if (!input.data) {
    return { handled: false };
  }

  const callback = parseReviewCallback(input.data);
  if (!callback) {
    if (input.data.startsWith("rv:")) {
      return staleResult("This review is no longer available.\nKeep going from the next notification.");
    }
    return { handled: false };
  }

  if (callback.kind === "hint") {
    return formatActionResult(await input.service.showHint({ sessionId: callback.sessionId, sequence: callback.sequence }));
  }

  if (callback.kind === "answer") {
    if (!input.messageDate) {
      return staleResult("This review cannot be recorded anymore.\nKeep going from the next notification.");
    }

    return formatActionResult(
      await input.service.answer({
        sessionId: callback.sessionId,
        sequence: callback.sequence,
        result: callback.result,
        questionSentAt: input.messageDate,
      }),
    );
  }

  return formatActionResult(await input.service.abandon({ sessionId: callback.sessionId }));
}

function formatActionResult(result: Awaited<ReturnType<ReviewService["answer"]>>): ReviewCallbackHandlerResult {
  if (result.status === "question") {
    return {
      handled: true,
      callbackText: "Next question.",
      edit: formatReviewQuestion(result.question),
    };
  }

  if (result.status === "completed") {
    return {
      handled: true,
      callbackText: "Review recorded.",
      edit: {
        text: formatReviewSummary(result.summary),
      },
    };
  }

  return staleResult(result.message);
}

function staleResult(text: string): ReviewCallbackHandlerResult {
  return {
    handled: true,
    callbackText: "This review is stale.",
    edit: {
      text,
    },
  };
}
