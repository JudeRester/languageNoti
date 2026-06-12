import { createApp } from "../app.js";
import { loadEnv } from "../config/env.js";
import { shouldFailForSenderRun } from "./sender-run-exit.js";

async function main(): Promise<void> {
  const app = createApp(loadEnv());
  try {
    const result = await app.senderRunner.run({ maxBatches: 10 });
    console.log(JSON.stringify(result, null, 2));
    if (shouldFailForSenderRun(result)) {
      process.exitCode = 1;
    }
  } finally {
    await app.prisma.$disconnect();
  }
}

void main();
