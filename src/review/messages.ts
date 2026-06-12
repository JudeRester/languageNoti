import { reviewAnswerCallback, reviewExitCallback, reviewHintCallback } from "./callback-data.js";
import type { ReviewQuestionView, ReviewSummary } from "./review-types.js";

export type ReviewMessage = {
  text: string;
  replyMarkup: {
    inline_keyboard: Array<Array<{ text: string; callback_data: string }>>;
  };
};

export function formatReviewQuestion(question: ReviewQuestionView): ReviewMessage {
  const lines = [
    `가볍게 확인 ${question.sequence} / ${question.totalCount}`,
    "",
    question.item.term,
  ];

  if (question.hintVisible) {
    lines.push("", question.item.meaning);
  } else {
    lines.push("", "뜻이 떠오르면 확인해보세요.");
  }

  const firstRow = question.hintVisible
    ? [
        { text: "괜찮았어요", callback_data: reviewAnswerCallback(question.sessionId, question.sequence, "known") },
        { text: "한 번 더", callback_data: reviewAnswerCallback(question.sessionId, question.sequence, "unsure") },
        { text: "자주 보여줘요", callback_data: reviewAnswerCallback(question.sessionId, question.sequence, "unknown") },
      ]
    : [
        { text: "뜻 보기", callback_data: reviewHintCallback(question.sessionId, question.sequence) },
        { text: "그만 보기", callback_data: reviewExitCallback(question.sessionId) },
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
    "가볍게 확인했어요.",
    "",
    `확인한 단어: ${summary.answeredCount}개`,
    `덜 보여줄 단어: ${summary.knownCount}개`,
    `한 번 더 볼 단어: ${summary.unsureCount}개`,
    `자주 보여줄 단어: ${summary.unknownCount}개`,
    "",
    "다시 보여줄 단어는 다음 노출에 자연스럽게 섞어둘게요.",
  ].join("\n");
}
