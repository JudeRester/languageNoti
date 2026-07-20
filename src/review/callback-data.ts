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
      kind: "next";
      sessionId: string;
      sequence: number;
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

export function reviewNextCallback(sessionId: string, sequence: number): string {
  return `rv:n:${sessionId}:${sequence}`;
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
    const sessionId = parts[2];
    if (!sessionId || !Number.isInteger(sequence) || sequence < 1) {
      return null;
    }
    return { kind: "hint", sessionId, sequence };
  }

  if (parts[1] === "a" && parts.length === 5) {
    const sequence = Number(parts[3]);
    const sessionId = parts[2];
    const result = parts[4];
    if (!sessionId || !Number.isInteger(sequence) || sequence < 1 || !isReviewResult(result)) {
      return null;
    }
    return { kind: "answer", sessionId, sequence, result };
  }

  if (parts[1] === "n" && parts.length === 4) {
    const sequence = Number(parts[3]);
    const sessionId = parts[2];
    if (!sessionId || !Number.isInteger(sequence) || sequence < 1) {
      return null;
    }
    return { kind: "next", sessionId, sequence };
  }

  if (parts[1] === "e" && parts.length === 3) {
    const sessionId = parts[2];
    return sessionId ? { kind: "exit", sessionId } : null;
  }

  return null;
}

function isReviewResult(value: string | undefined): value is ReviewResult {
  return value === "known" || value === "unsure" || value === "unknown";
}
