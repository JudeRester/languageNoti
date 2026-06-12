import type { ReviewResult } from "./review-types.js";

export type ReviewCallback =
  | {
      kind: "hint";
      sessionId: string;
      sequence: number;
    }
  | {
      kind: "answer";
      sessionId: string;
      sequence: number;
      result: ReviewResult;
    }
  | {
      kind: "exit";
      sessionId: string;
    };

export function reviewHintCallback(sessionId: string, sequence: number): string {
  return `rv:h:${sessionId}:${sequence}`;
}

export function reviewAnswerCallback(sessionId: string, sequence: number, result: ReviewResult): string {
  return `rv:a:${sessionId}:${sequence}:${result}`;
}

export function reviewExitCallback(sessionId: string): string {
  return `rv:e:${sessionId}`;
}

export function parseReviewCallback(data: string): ReviewCallback | null {
  const parts = data.split(":");
  if (parts[0] !== "rv") {
    return null;
  }

  if (parts[1] === "h" && parts.length === 4) {
    const sequence = Number(parts[3]);
    if (!Number.isInteger(sequence) || sequence < 1) {
      return null;
    }
    return { kind: "hint", sessionId: parts[2] ?? "", sequence };
  }

  if (parts[1] === "a" && parts.length === 5) {
    const sequence = Number(parts[3]);
    const result = parts[4];
    if (!Number.isInteger(sequence) || sequence < 1 || !isReviewResult(result)) {
      return null;
    }
    return { kind: "answer", sessionId: parts[2] ?? "", sequence, result };
  }

  if (parts[1] === "e" && parts.length === 3) {
    return { kind: "exit", sessionId: parts[2] ?? "" };
  }

  return null;
}

function isReviewResult(value: string | undefined): value is ReviewResult {
  return value === "known" || value === "unsure" || value === "unknown";
}
