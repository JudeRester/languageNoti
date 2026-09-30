import { setDefaultAutoSelectFamily } from "node:net";
import { PrismaAllowlistRepository } from "./admin/prisma-allowlist-repository.js";
import { PrismaCommandAttemptRepository } from "./admin/prisma-command-attempt-repository.js";
import { CommandService } from "./bot/command-service.js";
import { createBot } from "./bot/grammy-bot.js";
import type { AppEnv } from "./config/env.js";
import { PrismaExposureReviewSource } from "./exposure/prisma-review-source.js";
import { PrismaExposureSenderRepository } from "./exposure/prisma-sender-repository.js";
import { ExposureSender } from "./exposure/sender.js";
import { ExposureSenderRunner } from "./exposure/sender-runner.js";
import { createPrismaClient } from "./prisma/client.js";
import { CorpusExposureSource } from "./corpus/corpus-exposure-source.js";
import { CorpusStudySeeder } from "./corpus/corpus-study-seeder.js";
import { PrismaUserRepository, PrismaVocabularyRepository } from "./repositories/prisma-repositories.js";
import { PrismaReviewRepository } from "./review/prisma-review-repository.js";
import { ReviewService } from "./review/review-service.js";
import { DailyExposurePlannerRunner } from "./scheduler/daily-planner-runner.js";
import { PrismaExposurePlannerRepository } from "./scheduler/prisma-planner-repository.js";

export function createApp(env: AppEnv) {
  setDefaultAutoSelectFamily(false);

  const prisma = createPrismaClient(env.databaseUrl);
  const users = new PrismaUserRepository(prisma);
  const vocabulary = new PrismaVocabularyRepository(prisma);
  const exposurePlanner = new PrismaExposurePlannerRepository(prisma);
  const exposureSender = new PrismaExposureSenderRepository(prisma);
  const exposureReviewSource = new PrismaExposureReviewSource(prisma);
  const reviewRepository = new PrismaReviewRepository(prisma);
  const allowlistRepository = new PrismaAllowlistRepository(prisma);
  const commandAttemptRepository = new PrismaCommandAttemptRepository(prisma);
  const reviewService = new ReviewService({ repository: reviewRepository, now: () => new Date() });
  const commands = new CommandService({
    users,
    vocabulary,
    ...(env.multilingualProfilesEnabled ? { languages: users } : {}),
  });
  const bot = createBot(
    env.telegramBotToken,
    commands,
    reviewService,
    exposureReviewSource,
    reviewRepository,
    {
      envAllowedTelegramUserIds: env.allowedTelegramUserIds,
      source: allowlistRepository,
      commandAttempts: commandAttemptRepository,
    },
  );
  const dailyPlanner = new DailyExposurePlannerRunner({
    prisma,
    repository: exposurePlanner,
    now: () => new Date(),
    jitterMinutes: env.exposureJitterMinutes,
    ...(env.corpusAutoAddEnabled
      ? { corpusSeeder: new CorpusStudySeeder(new CorpusExposureSource(prisma), vocabulary) }
      : {}),
  });
  const sender = new ExposureSender({
    repository: exposureSender,
    telegram: bot.api,
    lockOwner: `language-noti:${env.appEnv}`,
    now: () => new Date(),
  });
  const senderRunner = new ExposureSenderRunner(sender);

  return {
    bot,
    commands,
    allowlistRepository,
    commandAttemptRepository,
    dailyPlanner,
    exposurePlanner,
    exposureReviewSource,
    exposureSender,
    reviewRepository,
    reviewService,
    sender,
    senderRunner,
    prisma,
  };
}
