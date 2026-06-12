import { describe, expect, it } from "vitest";
import { ExposureSenderRunner } from "../../src/exposure/sender-runner.js";
import type { ExposureSendOutcome } from "../../src/exposure/sender-types.js";

describe("ExposureSenderRunner", () => {
  it("drains due batches until no due batch is returned", async () => {
    const runner = new ExposureSenderRunner(fakeSender([{ status: "sent", batchId: "b1", telegramMessageId: "100" }, { status: "no_due_batch" }]));

    await expect(runner.run({ maxBatches: 5 })).resolves.toMatchObject({
      attemptedBatchCount: 1,
      sentCount: 1,
      failedCount: 0,
      unrecordedCount: 0,
      noDueBatch: true,
    });
  });

  it("counts failed batches", async () => {
    const runner = new ExposureSenderRunner(
      fakeSender([
        {
          status: "failed",
          batchId: "b1",
          reason: "blocked",
          error: "Forbidden",
        },
        { status: "no_due_batch" },
      ]),
    );

    await expect(runner.run({ maxBatches: 5 })).resolves.toMatchObject({
      attemptedBatchCount: 1,
      sentCount: 0,
      failedCount: 1,
      unrecordedCount: 0,
      noDueBatch: true,
    });
  });

  it("stops after an unrecorded send outcome", async () => {
    const runner = new ExposureSenderRunner(
      fakeSender([
        {
          status: "sent_unrecorded",
          batchId: "b1",
          telegramMessageId: "100",
          error: "Telegram send succeeded but the sent state was not recorded.",
        },
        { status: "sent", batchId: "b2", telegramMessageId: "101" },
      ]),
    );

    await expect(runner.run({ maxBatches: 5 })).resolves.toMatchObject({
      attemptedBatchCount: 1,
      sentCount: 0,
      failedCount: 0,
      unrecordedCount: 1,
      noDueBatch: false,
      outcomes: [
        {
          status: "sent_unrecorded",
          batchId: "b1",
          telegramMessageId: "100",
        },
      ],
    });
  });

  it("respects maxBatches", async () => {
    const runner = new ExposureSenderRunner(
      fakeSender([
        { status: "sent", batchId: "b1", telegramMessageId: "100" },
        { status: "sent", batchId: "b2", telegramMessageId: "101" },
        { status: "no_due_batch" },
      ]),
    );

    await expect(runner.run({ maxBatches: 1 })).resolves.toMatchObject({
      attemptedBatchCount: 1,
      sentCount: 1,
      failedCount: 0,
      unrecordedCount: 0,
      noDueBatch: false,
    });
  });
});

function fakeSender(outcomes: ExposureSendOutcome[]) {
  let index = 0;
  return {
    async sendNextDueBatch(): Promise<ExposureSendOutcome> {
      const outcome = outcomes[index] ?? { status: "no_due_batch" };
      index += 1;
      return outcome;
    },
  } as never;
}
