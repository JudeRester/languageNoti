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
      WITH stale_batches AS (
        UPDATE exposure_batches AS stale
        SET status = 'skipped',
            locked_at = NULL,
            lock_owner = NULL,
            last_error = 'stale_learning_profile',
            updated_at = ${now}
        WHERE stale.status = 'scheduled'
          AND stale.scheduled_for <= ${now}
          AND stale.learning_profile_id IS NOT NULL
          AND NOT EXISTS (
            SELECT 1
            FROM learning_profiles AS active_profile
            WHERE active_profile.id = stale.learning_profile_id
              AND active_profile.user_id = stale.user_id
              AND active_profile.status = 'active'
              AND active_profile.revision = stale.profile_revision
          )
        RETURNING stale.id
      )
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
          AND (
            exposure_batches.learning_profile_id IS NULL
            OR EXISTS (
              SELECT 1
              FROM learning_profiles AS active_profile
              WHERE active_profile.id = exposure_batches.learning_profile_id
                AND active_profile.user_id = exposure_batches.user_id
                AND active_profile.status = 'active'
                AND active_profile.revision = exposure_batches.profile_revision
            )
          )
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
        where: batch.learningProfileId
          ? {
              learningProfileId_learningDate: {
                learningProfileId: batch.learningProfileId,
                learningDate: batch.learningDate,
              },
            }
          : {
              userId_learningDate: {
                userId: batch.userId,
                learningDate: batch.learningDate,
              },
            },
        create: {
          userId: batch.userId,
          ...(batch.learningProfileId ? { learningProfileId: batch.learningProfileId } : {}),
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
        user: { include: { settings: true } },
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
    items: batch.items.map((item) => {
      const display = (item.displaySnapshot ?? null) as { article?: unknown; example?: unknown } | null;
      const article = display && typeof display.article === "string" ? display.article : null;
      const example = display && typeof display.example === "string" ? display.example : null;
      return {
        id: item.vocabularyItemId,
        term: item.termSnapshot,
        meaning: item.meaningSnapshot,
        ...(article ? { article } : {}),
        ...(example ? { example } : {}),
      };
    }),
    status: batch.status,
    attemptCount: batch.attemptCount,
    userStatus: batch.user.status,
    reviewCount: batch.user.settings?.reviewCount ?? 3,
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
