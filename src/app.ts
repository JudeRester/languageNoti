import { CommandService } from "./bot/command-service.js";
import { createBot } from "./bot/grammy-bot.js";
import type { AppEnv } from "./config/env.js";
import { PrismaExposureSenderRepository } from "./exposure/prisma-sender-repository.js";
import { createPrismaClient } from "./prisma/client.js";
import { PrismaUserRepository, PrismaVocabularyRepository } from "./repositories/prisma-repositories.js";
import { PrismaExposurePlannerRepository } from "./scheduler/prisma-planner-repository.js";

export function createApp(env: AppEnv) {
  const prisma = createPrismaClient(env.databaseUrl);
  const users = new PrismaUserRepository(prisma);
  const vocabulary = new PrismaVocabularyRepository(prisma);
  const exposurePlanner = new PrismaExposurePlannerRepository(prisma);
  const exposureSender = new PrismaExposureSenderRepository(prisma);
  const commands = new CommandService({ users, vocabulary });
  const bot = createBot(env.telegramBotToken, commands);

  return {
    bot,
    commands,
    exposurePlanner,
    exposureSender,
    prisma,
  };
}
