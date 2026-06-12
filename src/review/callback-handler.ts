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
      return {
        handled: true,
        callbackText: "이미 끝난 확인이에요.",
        edit: {
          text: "이 확인은 다시 열기 어려워요.\n다음 알림에서 이어갈게요.",
        },
      };
    }
    return { handled: false };
  }

  if (callback.kind === "hint") {
    return formatActionResult(await input.service.showHint({ sessionId: callback.sessionId, sequence: callback.sequence }));
  }

  if (callback.kind === "answer") {
    if (!input.messageDate) {
      return {
        handled: true,
        callbackText: "이미 끝난 확인이에요.",
        edit: {
          text: "이 확인은 다시 기록하기 어려워요.\n다음 알림에서 이어갈게요.",
        },
      };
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
      callbackText: "이어갈게요.",
      edit: formatReviewQuestion(result.question),
    };
  }

  if (result.status === "completed") {
    return {
      handled: true,
      callbackText: "기록했어요.",
      edit: {
        text: formatReviewSummary(result.summary),
      },
    };
  }

  return {
    handled: true,
    callbackText: "이미 끝난 확인이에요.",
    edit: {
      text: result.message,
    },
  };
}
