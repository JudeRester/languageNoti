import { CommandService } from "./bot/command-service.js";
import { createBot } from "./bot/grammy-bot.js";
import type { AppEnv } from "./config/env.js";
import { createPrismaClient } from "./prisma/client.js";
import { PrismaUserRepository, PrismaVocabularyRepository } from "./repositories/prisma-repositories.js";

export function createApp(env: AppEnv) {
  const prisma = createPrismaClient(env.databaseUrl);
  const users = new PrismaUserRepository(prisma);
  const vocabulary = new PrismaVocabularyRepository(prisma);
  const commands = new CommandService({ users, vocabulary });
  const bot = createBot(env.telegramBotToken, commands);

  return {
    bot,
    commands,
    prisma,
  };
}
