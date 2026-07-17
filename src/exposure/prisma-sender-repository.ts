import type { PrismaClient } from "@prisma/client";
import type { LocalDate, LocalTime } from "../time/local-date.js";
import type { ExposureSendFailureRecord, ExposureSendSuccessRecord, SendableExposureBatch } from "./sender-types.js";
import type { ExposureSenderRepository } from "./sender-repository.js";

type ClaimedBatchId = {
  id: string;
};

type PrismaSendableBatch = Awaited<ReturnType<PrismaExposureSenderRepository["getSendableBatch"]>>;

export class PrismaExposureSenderRepository implements ExposureSenderRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async claimNextDueBatch(now: Date, lockOwner: string): Promise<SendableExposureBatch | null> {
    const claimed = await this.prisma.$queryRaw<ClaimedBatchId[]>`
      UPDATE exposure_batches
      SET status = 'sending',
          locked_at = ${now},
          lock_owner = ${lockOwner},
          attempt_count = attempt_count + 1,
          updated_at = ${now}
      WHERE id = (
        SELECT exposure_batches.id
        FROM exposure_batches
        INNER JOIN users ON users.id = exposure_batches.user_id
        INNER JOIN user_settings ON user_settings.user_id = users.id
        WHERE exposure_batches.status = 'scheduled'
          AND exposure_batches.scheduled_for <= ${now}
          AND users.status = 'active'
          AND exposure_batches.learning_date = ((${now} AT TIME ZONE users.timezone)::date)
          AND ((${now} AT TIME ZONE users.timezone)::time >= user_settings.allowed_window_start::time)
          AND ((${now} AT TIME ZONE users.timezone)::time <= user_settings.allowed_window_end::time)
          AND (
            SELECT count(*)
            FROM exposure_batches AS sent_batches
            WHERE sent_batches.user_id = exposure_batches.user_id
              AND sent_batches.learning_date = exposure_batches.learning_date
              AND sent_batches.status = 'sent'
          ) < user_settings.max_pings_per_day
        ORDER BY exposure_batches.scheduled_for ASC, exposure_batches.id ASC
        FOR UPDATE SKIP LOCKED
        LIMIT 1
      )
      RETURNING id
    `;

    const batchId = claimed[0]?.id;
    if (!batchId) {
      return null;
    }

    const batch = await this.getSendableBatch(batchId);
    return batch ? mapSendableBatch(batch) : null;
  }

  async markBatchSent(record: ExposureSendSuccessRecord): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.exposureBatch.updateMany({
        where: {
          id: record.batchId,
          status: "sending",
          lockOwner: record.lockOwner,
        },
        data: {
          status: "sent",
          sentAt: record.sentAt,
          telegramMessageId: record.telegramMessageId,
          lockedAt: null,
          lockOwner: null,
          lastError: null,
        },
      });
      if (updated.count !== 1) {
        return false;
      }

      const batch = await tx.exposureBatch.findUniqueOrThrow({
        where: {
          id: record.batchId,
        },
        include: {
          items: {
            orderBy: { sequence: "asc" },
          },
        },
      });
      for (const item of batch.items) {
        await tx.exposureEvent.create({
          data: {
            userId: item.userId,
            vocabularyItemId: item.vocabularyItemId,
            batchId: batch.id,
            sequence: item.sequence,
            source: item.source,
            status: "sent",
            sentAt: record.sentAt,
            telegramMessageId: record.telegramMessageId,
          },
        });
        await tx.vocabularyItem.update({
          where: { id: item.vocabularyItemId },
          data: {
            lastExposedAt: record.sentAt,
            exposureCount: {
              increment: 1,
            },
          },
        });
      }
      await tx.dailyLearningState.upsert({
        where: {
          userId_learningDate: {
            userId: batch.userId,
            learningDate: batch.learningDate,
          },
        },
        create: {
          userId: batch.userId,
          learningDate: batch.learningDate,
          targetCount: batch.itemCount,
          exposedCount: batch.items.length,
        },
        update: {
          exposedCount: {
            increment: batch.items.length,
          },
        },
      });

      return true;
    });
  }

  async markBatchFailed(record: ExposureSendFailureRecord): Promise<boolean> {
    const updated = await this.prisma.exposureBatch.updateMany({
      where: {
        id: record.batchId,
        status: "sending",
        lockOwner: record.lockOwner,
      },
      data: {
        status: "failed",
        lockedAt: null,
        lockOwner: null,
        lastError:
          record.retryAfterSeconds === undefined
            ? `${record.reason}: ${record.error}`
            : `${record.reason}: ${record.error}; retry_after=${record.retryAfterSeconds}`,
      },
    });
    return updated.count === 1;
  }

  async getSendableBatch(batchId: string) {
    return this.prisma.exposureBatch.findUnique({
      where: { id: batchId },
      include: {
        user: true,
        items: {
          orderBy: { sequence: "asc" },
        },
      },
    });
  }
}

function mapSendableBatch(batch: NonNullable<PrismaSendableBatch>): SendableExposureBatch {
  return {
    id: batch.id,
    userId: batch.userId,
    chatId: batch.user.telegramUserId,
    sequence: sequenceFromIdempotencyKey(batch.idempotencyKey),
    idempotencyKey: batch.idempotencyKey,
    learningDate: dbDateToLocalDate(batch.learningDate),
    scheduledFor: batch.scheduledFor,
    scheduledLocalTime: batch.scheduledLocalTime as LocalTime,
    items: batch.items.map((item) => ({
      id: item.vocabularyItemId,
      term: item.termSnapshot,
      meaning: item.meaningSnapshot,
    })),
    status: batch.status,
    attemptCount: batch.attemptCount,
    userStatus: batch.user.status,
    ...(batch.lockOwner ? { lockOwner: batch.lockOwner } : {}),
  };
}

function sequenceFromIdempotencyKey(idempotencyKey: string): number {
  const sequence = Number(idempotencyKey.split(":").at(-1));
  return Number.isFinite(sequence) && sequence > 0 ? sequence : 1;
}

function dbDateToLocalDate(date: Date): LocalDate {
  return date.toISOString().slice(0, 10) as LocalDate;
}
