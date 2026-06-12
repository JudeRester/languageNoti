import type { ExposureSenderRunResult } from "../exposure/sender-runner.js";

export function shouldFailForSenderRun(result: ExposureSenderRunResult): boolean {
  return result.unrecordedCount > 0;
}
