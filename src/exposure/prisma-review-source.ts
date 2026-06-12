import type { PrismaClient } from "@prisma/client";
import type { ReviewItem } from "../review/review-types.js";

export type ExposureReviewSource = {
  getReviewItemsForBatch(batchId: string, limit: number, telegramUserId: string): Promise<{ userId: string; items: ReviewItem[] } | null>;
};

export class PrismaExposureReviewSource implements ExposureReviewSource {
  constructor(private readonly prisma: PrismaClient) {}

  async getReviewItemsForBatch(batchId: string, limit: number, telegramUserId: string): Promise<{ userId: string; items: ReviewItem[] } | null> {
    const batch = await this.prisma.exposureBatch.findUnique({
      where: { id: batchId },
      include: {
        user: true,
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
      items: batch.items.map((item) => ({
        id: item.vocabularyItemId,
        term: item.termSnapshot,
        meaning: item.meaningSnapshot,
      })),
    };
  }
}
