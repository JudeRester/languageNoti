import {
  reviewAnswerCallback,
  reviewExitCallback,
  reviewHintCallback,
  reviewNextCallback,
} from "./callback-data.js";
import type { ReviewQuestionView, ReviewRevealView, ReviewResult, ReviewSummary } from "./review-types.js";

export type ReviewMessage = {
  text: string;
  replyMarkup: {
    inline_keyboard: Array<Array<{ text: string; callback_data: string }>>;
  };
};

export function formatReviewQuestion(question: ReviewQuestionView): ReviewMessage {
  const lines = [
    `Quick check ${question.sequence} / ${question.totalCount}`,
    "",
    question.item.term,
    "",
    question.hintUsed
      ? `${formatMeaningCue(question.item.meaning)}\nRecord your recall before the full meaning is shown.`
      : "Choose your recall before the meaning is shown.",
  ];

  return {
    text: lines.join("\n"),
    replyMarkup: {
      inline_keyboard: [
        [
          { text: "I know it", callback_data: reviewAnswerCallback(question.sessionId, question.sequence, "known") },
          { text: "Not sure", callback_data: reviewAnswerCallback(question.sessionId, question.sequence, "unsure") },
          { text: "Show again", callback_data: reviewAnswerCallback(question.sessionId, question.sequence, "unknown") },
        ],
        [
          { text: question.hintUsed ? "Support used" : "Hint", callback_data: reviewHintCallback(question.sessionId, question.sequence) },
          { text: "Stop", callback_data: reviewExitCallback(question.sessionId) },
        ],
      ],
    },
  };
}

export function formatReviewReveal(reveal: ReviewRevealView): ReviewMessage {
  const finalItem = reveal.sequence >= reveal.totalCount;
  return {
    text: [
      `Quick check ${reveal.sequence} / ${reveal.totalCount}`,
      "",
      reveal.item.term,
      "",
      reveal.item.meaning,
      "",
      `Recall recorded: ${formatRecallResult(reveal.answer.result)}`,
      reveal.answer.hintUsed ? "Support used: yes" : "Support used: no",
    ].join("\n"),
    replyMarkup: {
      inline_keyboard: [
        [
          {
            text: finalItem ? "Finish" : "Next",
            callback_data: reviewNextCallback(reveal.sessionId, reveal.sequence),
          },
        ],
      ],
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

function formatRecallResult(result: ReviewResult): string {
  if (result === "known") return "I know it";
  if (result === "unsure") return "Not sure";
  return "Show again";
}

function formatMeaningCue(meaning: string): string {
  const characters = Array.from(meaning.trim());
  if (characters.length <= 1) {
    return `Meaning cue: ${characters.length} character`;
  }
  return `Meaning cue: ${characters[0]}${"•".repeat(Math.min(characters.length - 1, 4))}`;
}
