import type { CreateReviewSessionInput, ReviewRepository, SaveReviewAnswerInput } from "./review-repository.js";
import type { ReviewAnswerRecord, ReviewSessionRecord, ReviewSessionStatus } from "./review-types.js";

export class InMemoryReviewRepository implements ReviewRepository {
  private sessions = new Map<string, ReviewSessionRecord>();
  private answers = new Map<string, ReviewAnswerRecord>();
  private hinted = new Set<string>();
  private firstInteractionByAnswerKey = new Map<string, Date>();

  async createSession(input: CreateReviewSessionInput): Promise<ReviewSessionRecord> {
    const session: ReviewSessionRecord = {
      id: `review_${this.sessions.size + 1}`,
      userId: input.userId,
      sourceExposureBatchId: input.sourceExposureBatchId ?? null,
      status: "active",
      items: input.items,
      currentSequence: 1,
      startedAt: input.now,
      expiresAt: input.expiresAt,
      lastInteractionAt: input.now,
    };
    this.sessions.set(session.id, session);
    return session;
  }

  async getSession(sessionId: string): Promise<ReviewSessionRecord | null> {
    return this.sessions.get(sessionId) ?? null;
  }

  async findSessionBySourceExposureBatch(sourceExposureBatchId: string): Promise<ReviewSessionRecord | null> {
    return [...this.sessions.values()].find((session) => session.sourceExposureBatchId === sourceExposureBatchId) ?? null;
  }

  async setCurrentSequence(sessionId: string, sequence: number, now: Date): Promise<boolean> {
    const session = this.sessions.get(sessionId);
    if (!session || session.status !== "active") {
      return false;
    }
    this.sessions.set(sessionId, { ...session, currentSequence: sequence, lastInteractionAt: now });
    return true;
  }

  async markHintUsed(sessionId: string, sequence: number, now: Date): Promise<boolean> {
    const session = this.sessions.get(sessionId);
    if (!session || session.status !== "active" || session.currentSequence !== sequence) {
      return false;
    }
    const key = answerKey(sessionId, sequence);
    this.hinted.add(key);
    if (!this.firstInteractionByAnswerKey.has(key)) {
      this.firstInteractionByAnswerKey.set(key, now);
    }
    this.sessions.set(sessionId, { ...session, lastInteractionAt: now });
    return true;
  }

  async getFirstInteractionAt(sessionId: string, sequence: number): Promise<Date | null> {
    return this.firstInteractionByAnswerKey.get(answerKey(sessionId, sequence)) ?? null;
  }

  async saveAnswer(input: SaveReviewAnswerInput): Promise<ReviewAnswerRecord | "duplicate" | "stale"> {
    const session = this.sessions.get(input.sessionId);
    if (!session || session.status !== "active" || session.currentSequence !== input.sequence) {
      return "stale";
    }
    const item = session.items[input.sequence - 1];
    if (!item) {
      return "stale";
    }
    const key = answerKey(input.sessionId, input.sequence);
    if (this.answers.has(key)) {
      return "duplicate";
    }
    if (!this.firstInteractionByAnswerKey.has(key)) {
      this.firstInteractionByAnswerKey.set(key, input.answeredAt);
    }

    const answer: ReviewAnswerRecord = {
      sessionId: input.sessionId,
      vocabularyItemId: item.id,
      sequence: input.sequence,
      result: input.result,
      responseTimeMs: input.responseTimeMs,
      hintUsed: input.hintUsed,
      answeredAt: input.answeredAt,
    };
    this.answers.set(key, answer);
    this.sessions.set(input.sessionId, transitionSession(session, input.transition, input.answeredAt));
    return answer;
  }

  async completeSession(sessionId: string, now: Date): Promise<boolean> {
    const session = this.sessions.get(sessionId);
    if (!session || session.status !== "active") {
      return false;
    }
    this.sessions.set(sessionId, { ...session, status: "completed", lastInteractionAt: now });
    return true;
  }

  async setSessionStatus(sessionId: string, status: Extract<ReviewSessionStatus, "abandoned" | "expired">, now: Date): Promise<boolean> {
    const session = this.sessions.get(sessionId);
    if (!session || session.status !== "active") {
      return false;
    }
    this.sessions.set(sessionId, { ...session, status, lastInteractionAt: now });
    return true;
  }

  async listAnswers(sessionId: string): Promise<ReviewAnswerRecord[]> {
    return [...this.answers.values()]
      .filter((answer) => answer.sessionId === sessionId)
      .sort((a, b) => a.sequence - b.sequence);
  }

  async wasHintUsed(sessionId: string, sequence: number): Promise<boolean> {
    return this.hinted.has(answerKey(sessionId, sequence));
  }
}

function answerKey(sessionId: string, sequence: number): string {
  return `${sessionId}:${sequence}`;
}

function transitionSession(
  session: ReviewSessionRecord,
  transition: SaveReviewAnswerInput["transition"],
  now: Date,
): ReviewSessionRecord {
  if (transition.type === "complete") {
    return { ...session, status: "completed", lastInteractionAt: now };
  }
  return { ...session, currentSequence: transition.nextSequence, lastInteractionAt: now };
}
