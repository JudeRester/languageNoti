import type {
  AdvanceAfterRevealInput,
  CreateReviewSessionInput,
  ReviewRepository,
  SaveReviewAnswerInput,
} from "./review-repository.js";
import type {
  ReviewAnswerRecord,
  ReviewSessionItemRecord,
  ReviewSessionRecord,
  ReviewSessionStatus,
} from "./review-types.js";

const promptVersion = "review-recall-v2";

export class InMemoryReviewRepository implements ReviewRepository {
  private sessions = new Map<string, ReviewSessionRecord>();
  private answers = new Map<string, ReviewAnswerRecord>();
  private firstInteractionByAnswerKey = new Map<string, Date>();

  async createSession(input: CreateReviewSessionInput): Promise<ReviewSessionRecord> {
    const id = `review_${this.sessions.size + 1}`;
    const items: ReviewSessionItemRecord[] = input.items.map((item, index) => ({
      ...item,
      sessionId: id,
      sequence: index + 1,
      responsePhase: index === 0 ? "recall_pending" : "queued",
      promptVersion,
      questionShownAt: index === 0 ? input.now : null,
      meaningRevealedAt: null,
      advancedAt: null,
      hintUsed: false,
    }));
    const session: ReviewSessionRecord = {
      id,
      userId: input.userId,
      sourceExposureBatchId: input.sourceExposureBatchId ?? null,
      status: "active",
      items,
      currentSequence: 1,
      startedAt: input.now,
      expiresAt: input.expiresAt,
      lastInteractionAt: input.now,
    };
    this.sessions.set(session.id, session);
    return structuredClone(session);
  }

  async getSession(sessionId: string): Promise<ReviewSessionRecord | null> {
    const session = this.sessions.get(sessionId);
    return session ? structuredClone(session) : null;
  }

  async findSessionBySourceExposureBatch(sourceExposureBatchId: string): Promise<ReviewSessionRecord | null> {
    const session = [...this.sessions.values()].find(
      (candidate) => candidate.sourceExposureBatchId === sourceExposureBatchId,
    );
    return session ? structuredClone(session) : null;
  }

  async setCurrentSequence(sessionId: string, sequence: number, now: Date): Promise<boolean> {
    const session = this.sessions.get(sessionId);
    if (!session || session.status !== "active") return false;
    this.sessions.set(sessionId, { ...session, currentSequence: sequence, lastInteractionAt: now });
    return true;
  }

  async markHintUsed(sessionId: string, sequence: number, now: Date): Promise<boolean> {
    const session = this.sessions.get(sessionId);
    const item = session?.items[sequence - 1];
    if (
      !session ||
      session.status !== "active" ||
      session.currentSequence !== sequence ||
      !item ||
      item.responsePhase !== "recall_pending"
    ) {
      return false;
    }
    const key = answerKey(sessionId, sequence);
    if (!this.firstInteractionByAnswerKey.has(key)) {
      this.firstInteractionByAnswerKey.set(key, now);
    }
    this.sessions.set(sessionId, {
      ...session,
      items: replaceItem(session.items, sequence, { ...item, hintUsed: true }),
      lastInteractionAt: now,
    });
    return true;
  }

  async getFirstInteractionAt(sessionId: string, sequence: number): Promise<Date | null> {
    return this.firstInteractionByAnswerKey.get(answerKey(sessionId, sequence)) ?? null;
  }

  async saveAnswer(input: SaveReviewAnswerInput): Promise<ReviewAnswerRecord | "duplicate" | "stale"> {
    const session = this.sessions.get(input.sessionId);
    const item = session?.items[input.sequence - 1];
    const key = answerKey(input.sessionId, input.sequence);
    if (this.answers.has(key)) return "duplicate";
    if (
      !session ||
      session.status !== "active" ||
      session.currentSequence !== input.sequence ||
      !item ||
      item.responsePhase !== "recall_pending"
    ) {
      return "stale";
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
    this.sessions.set(input.sessionId, {
      ...session,
      items: replaceItem(session.items, input.sequence, {
        ...item,
        responsePhase: "meaning_revealed",
        meaningRevealedAt: input.answeredAt,
        hintUsed: input.hintUsed,
      }),
      lastInteractionAt: input.answeredAt,
    });
    return structuredClone(answer);
  }

  async getAnswer(sessionId: string, sequence: number): Promise<ReviewAnswerRecord | null> {
    const answer = this.answers.get(answerKey(sessionId, sequence));
    return answer ? structuredClone(answer) : null;
  }

  async advanceAfterReveal(input: AdvanceAfterRevealInput): Promise<"advanced" | "duplicate" | "stale"> {
    const session = this.sessions.get(input.sessionId);
    const item = session?.items[input.sequence - 1];
    if (item?.responsePhase === "advanced") return "duplicate";
    if (
      !session ||
      session.status !== "active" ||
      session.currentSequence !== input.sequence ||
      !item ||
      item.responsePhase !== "meaning_revealed" ||
      !this.answers.has(answerKey(input.sessionId, input.sequence))
    ) {
      return "stale";
    }

    let items = replaceItem(session.items, input.sequence, {
      ...item,
      responsePhase: "advanced",
      advancedAt: input.advancedAt,
    });
    if (input.transition.type === "complete") {
      this.sessions.set(input.sessionId, {
        ...session,
        status: "completed",
        items,
        lastInteractionAt: input.advancedAt,
      });
      return "advanced";
    }

    const nextItem = items[input.transition.nextSequence - 1];
    if (!nextItem || nextItem.responsePhase !== "queued") return "stale";
    items = replaceItem(items, input.transition.nextSequence, {
      ...nextItem,
      responsePhase: "recall_pending",
      questionShownAt: input.nextQuestionShownAt,
    });
    this.sessions.set(input.sessionId, {
      ...session,
      currentSequence: input.transition.nextSequence,
      items,
      lastInteractionAt: input.advancedAt,
    });
    return "advanced";
  }

  async completeSession(sessionId: string, now: Date): Promise<boolean> {
    const session = this.sessions.get(sessionId);
    if (!session || session.status !== "active") return false;
    this.sessions.set(sessionId, { ...session, status: "completed", lastInteractionAt: now });
    return true;
  }

  async setSessionStatus(
    sessionId: string,
    status: Extract<ReviewSessionStatus, "abandoned" | "expired">,
    now: Date,
  ): Promise<boolean> {
    const session = this.sessions.get(sessionId);
    if (!session || session.status !== "active") return false;
    this.sessions.set(sessionId, { ...session, status, lastInteractionAt: now });
    return true;
  }

  async listAnswers(sessionId: string): Promise<ReviewAnswerRecord[]> {
    return [...this.answers.values()]
      .filter((answer) => answer.sessionId === sessionId)
      .sort((a, b) => a.sequence - b.sequence)
      .map((answer) => structuredClone(answer));
  }

  async wasHintUsed(sessionId: string, sequence: number): Promise<boolean> {
    return this.sessions.get(sessionId)?.items[sequence - 1]?.hintUsed ?? false;
  }
}

function answerKey(sessionId: string, sequence: number): string {
  return `${sessionId}:${sequence}`;
}

function replaceItem(
  items: ReviewSessionItemRecord[],
  sequence: number,
  replacement: ReviewSessionItemRecord,
): ReviewSessionItemRecord[] {
  return items.map((item) => (item.sequence === sequence ? replacement : item));
}
