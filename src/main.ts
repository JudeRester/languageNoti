import { createApp } from "./app.js";
import { registerBotCommandMenu } from "./bot/grammy-bot.js";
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

  await registerBotCommandMenu(app.bot.api);
  await app.bot.start();
}

void main().catch((error: unknown) => {
  const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  console.error(`language-noti stopped unexpectedly: ${detail}`);
  process.exitCode = 1;
});
