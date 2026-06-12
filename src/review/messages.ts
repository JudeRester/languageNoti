import { reviewAnswerCallback, reviewExitCallback, reviewHintCallback } from "./callback-data.js";
import type { ReviewQuestionView, ReviewSummary } from "./review-types.js";

export type ReviewMessage = {
  text: string;
  replyMarkup: {
    inline_keyboard: Array<Array<{ text: string; callback_data: string }>>;
  };
};

export function formatReviewQuestion(question: ReviewQuestionView): ReviewMessage {
  const lines = [`Quick check ${question.sequence} / ${question.totalCount}`, "", question.item.term];

  if (question.hintVisible) {
    lines.push("", question.item.meaning);
  } else {
    lines.push("", "Tap hint when you want to see the meaning.");
  }

  const firstRow = question.hintVisible
    ? [
        { text: "I knew it", callback_data: reviewAnswerCallback(question.sessionId, question.sequence, "known") },
        { text: "Not sure", callback_data: reviewAnswerCallback(question.sessionId, question.sequence, "unsure") },
        { text: "Show again", callback_data: reviewAnswerCallback(question.sessionId, question.sequence, "unknown") },
      ]
    : [
        { text: "Hint", callback_data: reviewHintCallback(question.sessionId, question.sequence) },
        { text: "Stop", callback_data: reviewExitCallback(question.sessionId) },
      ];

  return {
    text: lines.join("\n"),
    replyMarkup: {
      inline_keyboard: [firstRow],
    },
  };
}

export function formatReviewSummary(summary: ReviewSummary): string {
  return [
    "Quick review recorded.",
    "",
    `Answered: ${summary.answeredCount}`,
    `Known: ${summary.knownCount}`,
    `Unsure: ${summary.unsureCount}`,
    `Show again: ${summary.unknownCount}`,
    "",
    "Words marked for another look will return in future exposure batches.",
  ].join("\n");
}
