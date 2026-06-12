import { describe, expect, it } from "vitest";
import { InMemoryExposureSenderRepository } from "../../src/exposure/in-memory-sender-repository.js";
import { ExposureSender } from "../../src/exposure/sender.js";
import type { ExposureSenderRepository } from "../../src/exposure/sender-repository.js";
import type { TelegramApiLike } from "../../src/telegram/send-wrapper.js";

const dueDate = new Date("2026-06-12T00:00:00.000Z");

describe("ExposureSender", () => {
  it("sends a due batch once and marks it sent", async () => {
    const repository = new InMemoryExposureSenderRepository();
    repository.addPlannedBatch(makeBatch());
    const telegram = createTelegram({ messageId: 100 });
    const sender = new ExposureSender({
      repository,
      telegram,
      lockOwner: "test",
      now: () => new Date("2026-06-12T00:01:00.000Z"),
    });

    expect(await sender.sendNextDueBatch()).toEqual({
      status: "sent",
      batchId: "batch_1",
      telegramMessageId: "100",
    });
    expect(await sender.sendNextDueBatch()).toEqual({ status: "no_due_batch" });
    expect(telegram.sentMessages).toHaveLength(1);
    expect(repository.getBatch("batch_1")).toMatchObject({
      status: "sent",
      telegramMessageId: "100",
      attemptCount: 1,
    });
  });

  it("records failures without marking the batch sent", async () => {
    const repository = new InMemoryExposureSenderRepository();
    repository.addPlannedBatch(makeBatch());
    const telegram = createTelegram({ error: { error_code: 403, description: "Forbidden: bot was blocked by the user" } });
    const sender = new ExposureSender({
      repository,
      telegram,
      lockOwner: "test",
      now: () => new Date("2026-06-12T00:01:00.000Z"),
    });

    expect(await sender.sendNextDueBatch()).toMatchObject({
      status: "failed",
      batchId: "batch_1",
      reason: "blocked",
    });
    expect(repository.getBatch("batch_1")).toMatchObject({
      status: "failed",
      attemptCount: 1,
      lastError: "blocked: Forbidden: bot was blocked by the user",
    });
  });

  it("does not send future batches", async () => {
    const repository = new InMemoryExposureSenderRepository();
    repository.addPlannedBatch(makeBatch());
    const telegram = createTelegram({ messageId: 100 });
    const sender = new ExposureSender({
      repository,
      telegram,
      lockOwner: "test",
      now: () => new Date("2026-06-11T23:00:00.000Z"),
    });

    expect(await sender.sendNextDueBatch()).toEqual({ status: "no_due_batch" });
    expect(telegram.sentMessages).toHaveLength(0);
  });

  it("does not claim paused users", async () => {
    const repository = new InMemoryExposureSenderRepository();
    repository.addPlannedBatch(makeBatch({ userStatus: "paused" }));
    const telegram = createTelegram({ messageId: 100 });
    const sender = new ExposureSender({
      repository,
      telegram,
      lockOwner: "test",
      now: () => new Date("2026-06-12T00:01:00.000Z"),
    });

    expect(await sender.sendNextDueBatch()).toEqual({ status: "no_due_batch" });
    expect(telegram.sentMessages).toHaveLength(0);
  });

  it("refuses to record a batch with the wrong lock owner", async () => {
    const repository = new InMemoryExposureSenderRepository();
    repository.addPlannedBatch(makeBatch());

    const claimed = await repository.claimNextDueBatch(new Date("2026-06-12T00:01:00.000Z"), "owner_a");
    expect(claimed?.id).toBe("batch_1");

    expect(
      await repository.markBatchSent({
        batchId: "batch_1",
        lockOwner: "owner_b",
        telegramMessageId: "100",
        sentAt: new Date("2026-06-12T00:01:00.000Z"),
      }),
    ).toBe(false);

    expect(repository.getBatch("batch_1")).toMatchObject({
      status: "sending",
      lockOwner: "owner_a",
    });
  });

  it("reports a sent but unrecorded batch when the post-send DB write fails", async () => {
    const batch = {
      ...makeBatch(),
      status: "sending" as const,
      attemptCount: 1,
      userStatus: "active" as const,
    };
    const repository: ExposureSenderRepository = {
      async claimNextDueBatch() {
        return batch;
      },
      async markBatchSent() {
        return false;
      },
      async markBatchFailed() {
        return false;
      },
    };
    const telegram = createTelegram({ messageId: 100 });
    const sender = new ExposureSender({
      repository,
      telegram,
      lockOwner: "test",
      now: () => new Date("2026-06-12T00:01:00.000Z"),
    });

    await expect(sender.sendNextDueBatch()).resolves.toEqual({
      status: "sent_unrecorded",
      batchId: "batch_1",
      telegramMessageId: "100",
      error: "Telegram send succeeded but the sent state was not recorded.",
    });
    expect(telegram.sentMessages).toHaveLength(1);
  });

  it("reports a failed but unrecorded batch when the failure DB write fails", async () => {
    const batch = {
      ...makeBatch(),
      status: "sending" as const,
      attemptCount: 1,
      userStatus: "active" as const,
    };
    const repository: ExposureSenderRepository = {
      async claimNextDueBatch() {
        return batch;
      },
      async markBatchSent() {
        return false;
      },
      async markBatchFailed() {
        return false;
      },
    };
    const telegram = createTelegram({ error: { error_code: 403, description: "Forbidden: bot was blocked by the user" } });
    const sender = new ExposureSender({
      repository,
      telegram,
      lockOwner: "test",
      now: () => new Date("2026-06-12T00:01:00.000Z"),
    });

    await expect(sender.sendNextDueBatch()).resolves.toEqual({
      status: "failed_unrecorded",
      batchId: "batch_1",
      reason: "blocked",
      error: "Forbidden: bot was blocked by the user",
      recordError: "Telegram send failed but the failed state was not recorded.",
    });
    expect(telegram.sentMessages).toHaveLength(1);
  });
});

function makeBatch(overrides: { userStatus?: "active" | "paused" | "blocked" } = {}) {
  return {
    id: "batch_1",
    userId: "user_1",
    chatId: "chat_1",
    sequence: 1,
    idempotencyKey: "exposure:user_1:2026-06-12:1",
    learningDate: "2026-06-12" as const,
    scheduledFor: dueDate,
    scheduledLocalTime: "09:00" as const,
    items: [{ id: "v1", term: "inevitable", meaning: "피할 수 없는" }],
    ...overrides,
  };
}

function createTelegram(result: { messageId?: number; error?: unknown }): TelegramApiLike & { sentMessages: Array<{ chatId: string | number; text: string }> } {
  const sentMessages: Array<{ chatId: string | number; text: string }> = [];
  return {
    sentMessages,
    async sendMessage(chatId, text) {
      sentMessages.push({ chatId, text });
      if (result.error) {
        throw result.error;
      }
      return { message_id: result.messageId ?? 1 };
    },
  };
}
