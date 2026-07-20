import type { PrismaClient } from "@prisma/client";
import { getLocalDate, type LocalDate } from "../time/local-date.js";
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

type PrismaReviewSession = Awaited<ReturnType<PrismaReviewRepository["getSessionWithItems"]>>;
type PrismaReviewAnswer = Awaited<ReturnType<PrismaReviewRepository["getAnswers"]>>[number];
const promptVersion = "review-recall-v2";

export class PrismaReviewRepository implements ReviewRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async createSession(input: CreateReviewSessionInput): Promise<ReviewSessionRecord> {
    try {
      const session = await this.prisma.$transaction(async (tx) => {
        const sourceBatch = input.sourceExposureBatchId
          ? await tx.exposureBatch.findFirst({
              where: { id: input.sourceExposureBatchId, userId: input.userId, status: "sent" },
              include: { items: true },
            })
          : null;
        if (input.sourceExposureBatchId && !sourceBatch) {
          throw new Error("Review source batch is unavailable or belongs to another user.");
        }
        const snapshots = new Map(sourceBatch?.items.map((item) => [item.vocabularyItemId, item]) ?? []);
        return tx.reviewSession.create({
          data: {
            userId: input.userId,
            ...(input.sourceExposureBatchId ? { sourceExposureBatchId: input.sourceExposureBatchId } : {}),
            ...(sourceBatch?.learningProfileId ? { learningProfileId: sourceBatch.learningProfileId } : {}),
            ...(sourceBatch?.profileRevision ? { profileRevision: sourceBatch.profileRevision } : {}),
            ...(sourceBatch?.targetLanguageSnapshot
              ? { targetLanguageSnapshot: sourceBatch.targetLanguageSnapshot }
              : {}),
            ...(sourceBatch?.explanationLanguageSnapshot
              ? { explanationLanguageSnapshot: sourceBatch.explanationLanguageSnapshot }
              : {}),
            startedAt: input.now,
            status: "active",
            itemCount: input.items.length,
            currentSequence: 1,
            expiresAt: input.expiresAt,
            lastInteractionAt: input.now,
            items: {
              create: input.items.map((item, index) => {
                const snapshot = snapshots.get(item.id);
                return {
                  userId: input.userId,
                  vocabularyItemId: item.id,
                  sequence: index + 1,
                  termSnapshot: snapshot?.termSnapshot ?? item.term,
                  meaningSnapshot: snapshot?.meaningSnapshot ?? item.meaning,
                  ...(snapshot?.sourceTypeSnapshot ? { sourceTypeSnapshot: snapshot.sourceTypeSnapshot } : {}),
                  ...(snapshot?.meaningLanguageSnapshot
                    ? { meaningLanguageSnapshot: snapshot.meaningLanguageSnapshot }
                    : {}),
                  ...(snapshot?.corpusReleaseIdSnapshot
                    ? { corpusReleaseIdSnapshot: snapshot.corpusReleaseIdSnapshot }
                    : {}),
                  ...(snapshot?.corpusSenseIdSnapshot ? { corpusSenseIdSnapshot: snapshot.corpusSenseIdSnapshot } : {}),
                  ...(snapshot?.selectedGlossIdSnapshot
                    ? { selectedGlossIdSnapshot: snapshot.selectedGlossIdSnapshot }
                    : {}),
                  ...(snapshot?.displaySnapshot ? { displaySnapshot: snapshot.displaySnapshot } : {}),
                  ...(snapshot?.rendererVersion ? { rendererVersion: snapshot.rendererVersion } : {}),
                  responsePhase: index === 0 ? "recall_pending" : "queued",
                  promptVersion,
                  questionShownAt: index === 0 ? input.now : null,
                };
              }),
            },
          },
          include: { items: { orderBy: { sequence: "asc" } } },
        });
      });

      return mapSession(session);
    } catch (error) {
      if (input.sourceExposureBatchId && isUniqueConstraintError(error)) {
        const existing = await this.findSessionBySourceExposureBatch(input.sourceExposureBatchId);
        if (existing) {
          return existing;
        }
      }
      throw error;
    }
  }

  async getSession(sessionId: string): Promise<ReviewSessionRecord | null> {
    const session = await this.getSessionWithItems(sessionId);
    return session ? mapSession(session) : null;
  }

  async findSessionBySourceExposureBatch(sourceExposureBatchId: string): Promise<ReviewSessionRecord | null> {
    const session = await this.prisma.reviewSession.findFirst({
      where: {
        sourceExposureBatchId,
      },
      include: {
        items: {
          orderBy: { sequence: "asc" },
        },
      },
    });
    return session ? mapSession(session) : null;
  }

  async isSessionOwnedByTelegramUser(sessionId: string, telegramUserId: string): Promise<boolean> {
    const session = await this.prisma.reviewSession.findFirst({
      where: {
        id: sessionId,
        user: {
          telegramUserId,
        },
      },
      select: {
        id: true,
      },
    });
    return Boolean(session);
  }

  async setCurrentSequence(sessionId: string, sequence: number, now: Date): Promise<boolean> {
    const updated = await this.prisma.reviewSession.updateMany({
      where: { id: sessionId, status: "active" },
      data: {
        currentSequence: sequence,
        lastInteractionAt: now,
      },
    });
    return updated.count === 1;
  }

  async markHintUsed(sessionId: string, sequence: number, now: Date): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const sessionUpdated = await tx.reviewSession.updateMany({
        where: {
          id: sessionId,
          status: "active",
          currentSequence: sequence,
        },
        data: { lastInteractionAt: now },
      });
      if (sessionUpdated.count !== 1) {
        return false;
      }

      const updated = await tx.reviewSessionItem.updateMany({
        where: {
          reviewSessionId: sessionId,
          sequence,
          responsePhase: "recall_pending",
        },
        data: {
          hintUsed: true,
        },
      });
      if (updated.count !== 1) {
        return false;
      }
      await tx.reviewSessionItem.updateMany({
        where: {
          reviewSessionId: sessionId,
          sequence,
          firstInteractionAt: null,
        },
        data: {
          firstInteractionAt: now,
        },
      });
      return true;
    });
  }

  async getFirstInteractionAt(sessionId: string, sequence: number): Promise<Date | null> {
    const item = await this.prisma.reviewSessionItem.findUnique({
      where: {
        reviewSessionId_sequence: {
          reviewSessionId: sessionId,
          sequence,
        },
      },
      select: {
        firstInteractionAt: true,
      },
    });
    return item?.firstInteractionAt ?? null;
  }

  async saveAnswer(input: SaveReviewAnswerInput): Promise<ReviewAnswerRecord | "duplicate" | "stale"> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const session = await tx.reviewSession.findFirst({
          where: {
            id: input.sessionId,
            status: "active",
            currentSequence: input.sequence,
          },
          include: {
            items: {
              where: { sequence: input.sequence },
            },
            user: {
              include: {
                settings: true,
              },
            },
            learningProfile: true,
          },
        });
        const item = session?.items[0];
        if (!session || !item) {
          return "stale";
        }
        if (item.responsePhase === "meaning_revealed" || item.responsePhase === "advanced") {
          return "duplicate";
        }
        if (item.responsePhase !== "recall_pending") {
          return "stale";
        }

        const existing = await tx.reviewAnswer.findUnique({
          where: {
            reviewSessionId_sequence: {
              reviewSessionId: input.sessionId,
              sequence: input.sequence,
            },
          },
        });
        if (existing) return "duplicate";

        const answer = await tx.reviewAnswer.create({
          data: {
            reviewSessionId: input.sessionId,
            vocabularyItemId: item.vocabularyItemId,
            sequence: input.sequence,
            result: input.result,
            responseTimeMs: input.responseTimeMs,
            hintUsed: input.hintUsed,
            answeredAt: input.answeredAt,
          },
        });
        const itemUpdated = await tx.reviewSessionItem.updateMany({
          where: {
            reviewSessionId: input.sessionId,
            sequence: input.sequence,
            responsePhase: "recall_pending",
          },
          data: {
            responsePhase: "meaning_revealed",
            meaningRevealedAt: input.answeredAt,
            hintUsed: input.hintUsed,
          },
        });
        if (itemUpdated.count !== 1) throw new ReviewTransitionFailed();
        await tx.reviewSessionItem.updateMany({
          where: {
            reviewSessionId: input.sessionId,
            sequence: input.sequence,
            firstInteractionAt: null,
          },
          data: { firstInteractionAt: input.answeredAt },
        });
        const sessionUpdated = await tx.reviewSession.updateMany({
          where: { id: input.sessionId, status: "active", currentSequence: input.sequence },
          data: { lastInteractionAt: input.answeredAt },
        });
        if (sessionUpdated.count !== 1) throw new ReviewTransitionFailed();

        await tx.vocabularyItem.update({
          where: { id: item.vocabularyItemId },
          data: {
            lastReviewedAt: input.answeredAt,
            reviewCount: { increment: 1 },
            ...(input.result === "known" ? {} : { mistakeCount: { increment: 1 } }),
          },
        });
        const learningDate = localDateToDbDate(getLocalDate(input.answeredAt, session.user.timezone));
        await tx.dailyLearningState.upsert({
          where: session.learningProfileId
            ? {
                learningProfileId_learningDate: {
                  learningProfileId: session.learningProfileId,
                  learningDate,
                },
              }
            : { userId_learningDate: { userId: session.userId, learningDate } },
          create: {
            userId: session.userId,
            ...(session.learningProfileId ? { learningProfileId: session.learningProfileId } : {}),
            learningDate,
            targetCount: session.learningProfile?.dailyTargetCount ?? session.user.settings?.dailyTargetCount ?? 0,
            exposedCount: 0,
            reviewedCount: 1,
            carryoverCount: 0,
            backlogCount: 0,
          },
          update: { reviewedCount: { increment: 1 } },
        });
        return mapAnswer(answer);
      });
    } catch (error) {
      if (error instanceof ReviewTransitionFailed) {
        return "stale";
      }
      if (isUniqueConstraintError(error)) {
        return "duplicate";
      }
      throw error;
    }
  }

  async getAnswer(sessionId: string, sequence: number): Promise<ReviewAnswerRecord | null> {
    const answer = await this.prisma.reviewAnswer.findUnique({
      where: {
        reviewSessionId_sequence: {
          reviewSessionId: sessionId,
          sequence,
        },
      },
    });
    return answer ? mapAnswer(answer) : null;
  }

  async advanceAfterReveal(input: AdvanceAfterRevealInput): Promise<"advanced" | "duplicate" | "stale"> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const session = await tx.reviewSession.findUnique({
          where: { id: input.sessionId },
          include: {
            items: { where: { sequence: { in: [input.sequence, input.sequence + 1] } } },
            answers: { where: { sequence: input.sequence }, select: { id: true } },
          },
        });
        const item = session?.items.find((candidate) => candidate.sequence === input.sequence);
        if (item?.responsePhase === "advanced") return "duplicate";
        if (
          !session ||
          session.status !== "active" ||
          session.currentSequence !== input.sequence ||
          !item ||
          item.responsePhase !== "meaning_revealed" ||
          session.answers.length !== 1
        ) {
          return "stale";
        }

        const itemUpdated = await tx.reviewSessionItem.updateMany({
          where: {
            reviewSessionId: input.sessionId,
            sequence: input.sequence,
            responsePhase: "meaning_revealed",
          },
          data: { responsePhase: "advanced", advancedAt: input.advancedAt },
        });
        if (itemUpdated.count !== 1) throw new ReviewTransitionFailed();

        if (input.transition.type === "advance") {
          const nextUpdated = await tx.reviewSessionItem.updateMany({
            where: {
              reviewSessionId: input.sessionId,
              sequence: input.transition.nextSequence,
              responsePhase: "queued",
              questionShownAt: null,
            },
            data: {
              responsePhase: "recall_pending",
              questionShownAt: input.nextQuestionShownAt,
            },
          });
          if (nextUpdated.count !== 1) throw new ReviewTransitionFailed();
        }

        const sessionUpdated = await tx.reviewSession.updateMany({
          where: { id: input.sessionId, status: "active", currentSequence: input.sequence },
          data:
            input.transition.type === "complete"
              ? { status: "completed", endedAt: input.advancedAt, lastInteractionAt: input.advancedAt }
              : { currentSequence: input.transition.nextSequence, lastInteractionAt: input.advancedAt },
        });
        if (sessionUpdated.count !== 1) throw new ReviewTransitionFailed();
        return "advanced";
      });
    } catch (error) {
      if (error instanceof ReviewTransitionFailed) return "stale";
      throw error;
    }
  }

  async completeSession(sessionId: string, now: Date): Promise<boolean> {
    const updated = await this.prisma.reviewSession.updateMany({
      where: { id: sessionId, status: "active" },
      data: {
        status: "completed",
        endedAt: now,
        lastInteractionAt: now,
      },
    });
    return updated.count === 1;
  }

  async setSessionStatus(sessionId: string, status: Extract<ReviewSessionStatus, "abandoned" | "expired">, now: Date): Promise<boolean> {
    const updated = await this.prisma.reviewSession.updateMany({
      where: { id: sessionId, status: "active" },
      data: {
        status,
        endedAt: now,
        lastInteractionAt: now,
      },
    });
    return updated.count === 1;
  }

  async listAnswers(sessionId: string): Promise<ReviewAnswerRecord[]> {
    const answers = await this.getAnswers(sessionId);
    return answers.map(mapAnswer);
  }

  async wasHintUsed(sessionId: string, sequence: number): Promise<boolean> {
    const item = await this.prisma.reviewSessionItem.findUnique({
      where: {
        reviewSessionId_sequence: {
          reviewSessionId: sessionId,
          sequence,
        },
      },
      select: {
        hintUsed: true,
      },
    });
    return item?.hintUsed ?? false;
  }

  async getSessionWithItems(sessionId: string) {
    return this.prisma.reviewSession.findUnique({
      where: { id: sessionId },
      include: {
        items: {
          orderBy: { sequence: "asc" },
        },
      },
    });
  }

  async getAnswers(sessionId: string) {
    return this.prisma.reviewAnswer.findMany({
      where: { reviewSessionId: sessionId },
      orderBy: { sequence: "asc" },
    });
  }
}

function mapSession(session: NonNullable<PrismaReviewSession>): ReviewSessionRecord {
  return {
    id: session.id,
    userId: session.userId,
    sourceExposureBatchId: session.sourceExposureBatchId,
    status: session.status,
    items: session.items.map(mapReviewItem),
    currentSequence: session.currentSequence,
    startedAt: session.startedAt,
    expiresAt: session.expiresAt,
    lastInteractionAt: session.lastInteractionAt,
  };
}

function mapReviewItem(item: {
  reviewSessionId: string;
  vocabularyItemId: string;
  sequence: number;
  termSnapshot: string;
  meaningSnapshot: string;
  responsePhase: ReviewSessionItemRecord["responsePhase"];
  promptVersion: string;
  questionShownAt: Date | null;
  meaningRevealedAt: Date | null;
  advancedAt: Date | null;
  hintUsed: boolean;
}): ReviewSessionItemRecord {
  return {
    sessionId: item.reviewSessionId,
    id: item.vocabularyItemId,
    sequence: item.sequence,
    term: item.termSnapshot,
    meaning: item.meaningSnapshot,
    responsePhase: item.responsePhase,
    promptVersion: item.promptVersion,
    questionShownAt: item.questionShownAt,
    meaningRevealedAt: item.meaningRevealedAt,
    advancedAt: item.advancedAt,
    hintUsed: item.hintUsed,
  };
}

function mapAnswer(answer: PrismaReviewAnswer): ReviewAnswerRecord {
  return {
    sessionId: answer.reviewSessionId,
    vocabularyItemId: answer.vocabularyItemId,
    sequence: answer.sequence,
    result: answer.result,
    responseTimeMs: answer.responseTimeMs,
    hintUsed: answer.hintUsed,
    answeredAt: answer.answeredAt,
  };
}

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

function localDateToDbDate(date: LocalDate): Date {
  return new Date(`${date}T00:00:00.000Z`);
}

class ReviewTransitionFailed extends Error {}
