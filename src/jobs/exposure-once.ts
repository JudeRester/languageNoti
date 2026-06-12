import { createApp } from "../app.js";
import { loadEnv } from "../config/env.js";
import { shouldFailForSenderRun } from "./sender-run-exit.js";

const defaultMaxSendBatches = 10;

async function main(): Promise<void> {
  const app = createApp(loadEnv());
  try {
    const planned = await app.dailyPlanner.runOnce();
    const sent = await app.senderRunner.run({ maxBatches: defaultMaxSendBatches });
    console.log(JSON.stringify({ planned, sent }, null, 2));
    if (shouldFailForSenderRun(sent)) {
      process.exitCode = 1;
    }
  } finally {
    await app.prisma.$disconnect();
  }
}

void main();
