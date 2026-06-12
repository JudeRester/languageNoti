import type { ExposureSender } from "./sender.js";
import type { ExposureSendOutcome } from "./sender-types.js";

export type ExposureSenderRunnerInput = {
  maxBatches: number;
};

export type ExposureSenderRunResult = {
  attemptedBatchCount: number;
  sentCount: number;
  failedCount: number;
  unrecordedCount: number;
  noDueBatch: boolean;
  outcomes: ExposureSendOutcome[];
};

export class ExposureSenderRunner {
  constructor(private readonly sender: ExposureSender) {}

  async run(input: ExposureSenderRunnerInput): Promise<ExposureSenderRunResult> {
    const result: ExposureSenderRunResult = {
      attemptedBatchCount: 0,
      sentCount: 0,
      failedCount: 0,
      unrecordedCount: 0,
      noDueBatch: false,
      outcomes: [],
    };

    for (let index = 0; index < input.maxBatches; index += 1) {
      const outcome = await this.sender.sendNextDueBatch();
      result.outcomes.push(outcome);
      if (outcome.status === "no_due_batch") {
        result.noDueBatch = true;
        break;
      }
      result.attemptedBatchCount += 1;
      if (outcome.status === "sent") {
        result.sentCount += 1;
      }
      if (outcome.status === "failed") {
        result.failedCount += 1;
      }
      if (outcome.status === "sent_unrecorded" || outcome.status === "failed_unrecorded") {
        result.unrecordedCount += 1;
        break;
      }
    }

    return result;
  }
}
