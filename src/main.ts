import { createApp } from "./app.js";
import { loadEnv } from "./config/env.js";

export async function main(): Promise<void> {
  const env = loadEnv();
  console.log(`language-noti booting in ${env.appEnv}`);

  const app = createApp(env);

  const stop = async () => {
    await app.bot.stop();
    await app.prisma.$disconnect();
  };
  process.once("SIGINT", () => {
    void stop();
  });
  process.once("SIGTERM", () => {
    void stop();
  });

  await app.bot.start();
}

void main();
