import type { PrismaClient } from "@prisma/client";
import type { ReviewItem } from "../review/review-types.js";

export type ExposureReviewSource = {
  getReviewItemsForBatch(
    batchId: string,
    limit: number,
    telegramUserId: string,
  ): Promise<{ userId: string; items: ReviewItem[]; reviewCount: number } | null>;
  markBatchOpened(batchId: string, telegramUserId: string, openedAt: Date): Promise<boolean>;
};

export class PrismaExposureReviewSource implements ExposureReviewSource {
  constructor(private readonly prisma: PrismaClient) {}

  async getReviewItemsForBatch(
    batchId: string,
    limit: number,
    telegramUserId: string,
  ): Promise<{ userId: string; items: ReviewItem[]; reviewCount: number } | null> {
    const batch = await this.prisma.exposureBatch.findUnique({
      where: { id: batchId },
      include: {
        user: { include: { settings: true } },
        items: {
          orderBy: { sequence: "asc" },
          take: limit,
        },
      },
    });
    if (!batch || batch.status !== "sent" || batch.user.telegramUserId !== telegramUserId) {
      return null;
    }

    return {
      userId: batch.userId,
      reviewCount: batch.user.settings?.reviewCount ?? 3,
      items: batch.items.map((item) => ({
        id: item.vocabularyItemId,
        term: item.termSnapshot,
        meaning: item.meaningSnapshot,
      })),
    };
  }

  async markBatchOpened(batchId: string, telegramUserId: string, openedAt: Date): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const batch = await tx.exposureBatch.findUnique({
        where: { id: batchId },
        include: {
          user: true,
        },
      });
      if (!batch || batch.status !== "sent" || batch.user.telegramUserId !== telegramUserId) {
        return false;
      }

      await tx.exposureEvent.updateMany({
        where: {
          batchId,
          openedAt: null,
        },
        data: {
          openedAt,
        },
      });
      return true;
    });
  }
}
