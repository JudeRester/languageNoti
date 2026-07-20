import type { PrismaClient } from "@prisma/client";
import { createApp } from "../app.js";
import { loadEnv } from "../config/env.js";
import { checkTelegramToken, errorMessage, evaluatePreflightOk } from "./preflight-checks.js";

const requiredTables = [
  "users",
  "user_settings",
  "learning_profiles",
  "vocabulary_items",
  "corpus_releases",
  "corpus_lexemes",
  "corpus_senses",
  "corpus_glosses",
  "corpus_examples",
  "exposure_batches",
  "exposure_batch_items",
  "exposure_events",
  "review_sessions",
  "review_session_items",
  "review_answers",
  "daily_learning_states",
];

const requiredEnums = [
  "UserStatus",
  "VocabularyStatus",
  "LearningProfileStatus",
  "VocabularySourceType",
  "VocabularyIdentityType",
  "CorpusReleaseStatus",
  "CorpusReviewStatus",
  "CorpusContentKind",
  "BatchStatus",
  "BatchSizeMode",
  "ExposureEventStatus",
  "ExposureEventSource",
  "ReviewSessionStatus",
  "ReviewResult",
  "ReviewResponsePhase",
];

type NamedRow = {
  name: string;
};

type MigrationSummaryRow = {
  applied_count: number;
  unresolved_count: number;
};

async function main(): Promise<void> {
  const checkedAt = new Date();
  const env = loadEnv();
  const telegramToken = checkTelegramToken(env.telegramBotToken);
  let app: ReturnType<typeof createApp> | null = null;

  try {
    app = createApp(env);
    const prisma = app.prisma;
    await prisma.$queryRaw`SELECT 1`;
    const tables = await listExistingTables(prisma);
    const enums = await listExistingEnums(prisma);
    const migrationTableExists = tables.includes("_prisma_migrations");
    const migrationSummary = migrationTableExists ? await getMigrationSummary(prisma) : { applied_count: 0, unresolved_count: 0 };
    const missingTables = requiredTables.filter((table) => !tables.includes(table));
    const missingEnums = requiredEnums.filter((name) => !enums.includes(name));
    const failedModelChecks = await checkPrismaModels(prisma);
    const ok = evaluatePreflightOk({
      telegramTokenValid: telegramToken.valid,
      missingTables,
      missingEnums,
      failedModelChecks,
      migrationTableExists,
      appliedMigrationCount: migrationSummary.applied_count,
      unresolvedMigrationCount: migrationSummary.unresolved_count,
    });

    console.log(
      JSON.stringify(
        {
          ok,
          checkedAt: checkedAt.toISOString(),
          appEnv: env.appEnv,
          env: {
            databaseUrlPresent: env.databaseUrl.trim().length > 0,
            telegramBotTokenPresent: env.telegramBotToken.trim().length > 0,
            telegramBotTokenLooksValid: telegramToken.valid,
            warnings: telegramToken.warnings,
          },
          app: {
            created: true,
          },
          database: {
            connected: true,
            migrationTableExists,
            appliedMigrationCount: migrationSummary.applied_count,
            unresolvedMigrationCount: migrationSummary.unresolved_count,
            missingTables,
            missingEnums,
            failedModelChecks,
          },
        },
        null,
        2,
      ),
    );

    if (!ok) {
      process.exitCode = 1;
    }
  } catch (error) {
    console.log(
      JSON.stringify(
        {
          ok: false,
          checkedAt: checkedAt.toISOString(),
          appEnv: env.appEnv,
          env: {
            databaseUrlPresent: env.databaseUrl.trim().length > 0,
            telegramBotTokenPresent: env.telegramBotToken.trim().length > 0,
            telegramBotTokenLooksValid: telegramToken.valid,
            warnings: telegramToken.warnings,
          },
          app: {
            created: Boolean(app),
          },
          database: {
            connected: false,
          },
          error: errorMessage(error),
        },
        null,
        2,
      ),
    );
    process.exitCode = 1;
  } finally {
    await app?.prisma.$disconnect();
  }
}

async function listExistingTables(prisma: PrismaClient): Promise<string[]> {
  const rows = await prisma.$queryRaw<NamedRow[]>`
    SELECT table_name AS name
    FROM information_schema.tables
    WHERE table_schema = 'public'
  `;
  return rows.map((row) => row.name);
}

async function listExistingEnums(prisma: PrismaClient): Promise<string[]> {
  const rows = await prisma.$queryRaw<NamedRow[]>`
    SELECT t.typname AS name
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typtype = 'e'
      AND n.nspname = 'public'
  `;
  return rows.map((row) => row.name);
}

async function getMigrationSummary(prisma: PrismaClient): Promise<MigrationSummaryRow> {
  const rows = await prisma.$queryRaw<MigrationSummaryRow[]>`
    SELECT
      COUNT(*) FILTER (WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL)::int AS applied_count,
      COUNT(*) FILTER (WHERE finished_at IS NULL AND rolled_back_at IS NULL)::int AS unresolved_count
    FROM "_prisma_migrations"
  `;
  return rows[0] ?? { applied_count: 0, unresolved_count: 0 };
}

async function checkPrismaModels(prisma: PrismaClient): Promise<string[]> {
  const failed: string[] = [];
  await checkModel(failed, "user", () => prisma.user.count());
  await checkModel(failed, "userSettings", () => prisma.userSettings.count());
  await checkModel(failed, "learningProfile", () => prisma.learningProfile.count());
  await checkModel(failed, "vocabularyItem", () => prisma.vocabularyItem.count());
  await checkModel(failed, "corpusRelease", () => prisma.corpusRelease.count());
  await checkModel(failed, "corpusLexeme", () => prisma.corpusLexeme.count());
  await checkModel(failed, "corpusSense", () => prisma.corpusSense.count());
  await checkModel(failed, "corpusGloss", () => prisma.corpusGloss.count());
  await checkModel(failed, "corpusExample", () => prisma.corpusExample.count());
  await checkModel(failed, "exposureBatch", () => prisma.exposureBatch.count());
  await checkModel(failed, "exposureBatchItem", () => prisma.exposureBatchItem.count());
  await checkModel(failed, "exposureEvent", () => prisma.exposureEvent.count());
  await checkModel(failed, "reviewSession", () => prisma.reviewSession.count());
  await checkModel(failed, "reviewSessionItem", () => prisma.reviewSessionItem.count());
  await checkModel(failed, "reviewAnswer", () => prisma.reviewAnswer.count());
  await checkModel(failed, "dailyLearningState", () => prisma.dailyLearningState.count());
  return failed;
}

async function checkModel(failed: string[], name: string, count: () => Promise<number>): Promise<void> {
  try {
    await count();
  } catch {
    failed.push(name);
  }
}

void main();
