import { createApp } from "../app.js";
import { loadEnv } from "../config/env.js";
import { shouldFailForSenderRun } from "./sender-run-exit.js";

const maxBatchesPerRun = 1;

async function main(): Promise<void> {
  const app = createApp(loadEnv());
  try {
    const planned = await app.dailyPlanner.runOnce();
    const sent = await app.senderRunner.run({ maxBatches: maxBatchesPerRun });
    console.log(JSON.stringify({ planned, sent, maxBatchesPerRun }, null, 2));
    if (shouldFailForSenderRun(sent) || sent.failedCount > 0) {
      process.exitCode = 1;
    }
  } finally {
    await app.prisma.$disconnect();
  }
}

void main();
