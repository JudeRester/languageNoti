import type { PrismaClient } from "@prisma/client";
import { getLocalDate, type LocalDate } from "../time/local-date.js";
import type { CreateReviewSessionInput, ReviewRepository, SaveReviewAnswerInput } from "./review-repository.js";
import type { ReviewAnswerRecord, ReviewItem, ReviewSessionRecord, ReviewSessionStatus } from "./review-types.js";

type PrismaReviewSession = Awaited<ReturnType<PrismaReviewRepository["getSessionWithItems"]>>;
type PrismaReviewAnswer = Awaited<ReturnType<PrismaReviewRepository["getAnswers"]>>[number];

export class PrismaReviewRepository implements ReviewRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async createSession(input: CreateReviewSessionInput): Promise<ReviewSessionRecord> {
    try {
      const session = await this.prisma.reviewSession.create({
        data: {
          userId: input.userId,
          ...(input.sourceExposureBatchId ? { sourceExposureBatchId: input.sourceExposureBatchId } : {}),
          startedAt: input.now,
          status: "active",
          itemCount: input.items.length,
          currentSequence: 1,
          expiresAt: input.expiresAt,
          lastInteractionAt: input.now,
          items: {
            create: input.items.map((item, index) => ({
              userId: input.userId,
              vocabularyItemId: item.id,
              sequence: index + 1,
              termSnapshot: item.term,
              meaningSnapshot: item.meaning,
            })),
          },
        },
        include: {
          items: {
            orderBy: { sequence: "asc" },
          },
        },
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
          },
        });
        const item = session?.items[0];
        if (!session || !item) {
          return "stale";
        }

        try {
          await tx.reviewSessionItem.updateMany({
            where: {
              reviewSessionId: input.sessionId,
              sequence: input.sequence,
            },
            data: {
              hintUsed: input.hintUsed,
            },
          });
          await tx.reviewSessionItem.updateMany({
            where: {
              reviewSessionId: input.sessionId,
              sequence: input.sequence,
              firstInteractionAt: null,
            },
            data: {
              firstInteractionAt: input.answeredAt,
            },
          });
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
          const transitionUpdated = await tx.reviewSession.updateMany({
            where: {
              id: input.sessionId,
              status: "active",
              currentSequence: input.sequence,
            },
            data:
              input.transition.type === "complete"
                ? { status: "completed", endedAt: input.answeredAt, lastInteractionAt: input.answeredAt }
                : { currentSequence: input.transition.nextSequence, lastInteractionAt: input.answeredAt },
          });
          if (transitionUpdated.count !== 1) {
            throw new ReviewTransitionFailed();
          }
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
            where: {
              userId_learningDate: {
                userId: session.userId,
                learningDate,
              },
            },
            create: {
              userId: session.userId,
              learningDate,
              targetCount: session.user.settings?.dailyTargetCount ?? 0,
              exposedCount: 0,
              reviewedCount: 1,
              carryoverCount: 0,
              backlogCount: 0,
            },
            update: {
              reviewedCount: {
                increment: 1,
              },
            },
          });
          return mapAnswer(answer);
        } catch (error) {
          if (isUniqueConstraintError(error)) {
            const existing = await tx.reviewAnswer.findUnique({
              where: {
                reviewSessionId_sequence: {
                  reviewSessionId: input.sessionId,
                  sequence: input.sequence,
                },
              },
              select: { id: true },
            });
            if (existing) {
              return "duplicate";
            }
          }
          throw error;
        }
      });
    } catch (error) {
      if (error instanceof ReviewTransitionFailed) {
        return "stale";
      }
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

function mapReviewItem(item: { vocabularyItemId: string; termSnapshot: string; meaningSnapshot: string }): ReviewItem {
  return {
    id: item.vocabularyItemId,
    term: item.termSnapshot,
    meaning: item.meaningSnapshot,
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
