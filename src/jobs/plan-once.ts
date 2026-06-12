import { createApp } from "../app.js";
import { loadEnv } from "../config/env.js";

async function main(): Promise<void> {
  const app = createApp(loadEnv());
  try {
    const result = await app.dailyPlanner.runOnce();
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await app.prisma.$disconnect();
  }
}

void main();
