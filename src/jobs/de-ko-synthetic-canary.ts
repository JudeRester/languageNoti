import { createApp } from "../app.js";
import { loadEnv } from "../config/env.js";
import { PrismaExposureReviewSource } from "../exposure/prisma-review-source.js";
import { PrismaExposureSenderRepository } from "../exposure/prisma-sender-repository.js";
import { ExposureSender } from "../exposure/sender.js";
import { ExposureSenderRunner } from "../exposure/sender-runner.js";
import { PrismaUserRepository, PrismaVocabularyRepository } from "../repositories/prisma-repositories.js";
import { PrismaReviewRepository } from "../review/prisma-review-repository.js";
import { ReviewService } from "../review/review-service.js";
import { DailyExposurePlannerRunner } from "../scheduler/daily-planner-runner.js";
import { PrismaExposurePlannerRepository } from "../scheduler/prisma-planner-repository.js";
import { getLocalDate, localDateTimeToUtc } from "../time/local-date.js";

const canaryWords = [
  { term: "Haus", meaning: "집" },
  { term: "Wasser", meaning: "물" },
  { term: "lernen", meaning: "배우다" },
] as const;

async function main(): Promise<void> {
  const env = loadEnv();
  if (!env.multilingualProfilesEnabled) {
    throw new Error("MULTILINGUAL_PROFILES_ENABLED=true is required for the synthetic canary.");
  }

  const app = createApp(env);
  const prisma = app.prisma;
  const telegramUserId = `internal-canary-${Date.now()}`;
  const sentMessages: Array<{ chatId: string; text: string }> = [];
  const localDate = getLocalDate(new Date(), "Asia/Seoul");
  let currentNow = localDateTimeToUtc(localDate, "08:59", "Asia/Seoul");
  let tick = 0;
  const now = () => new Date(currentNow.getTime() + tick++ * 1_000);

  try {
    const [activeRealUsers, preexistingSendableBatches] = await Promise.all([
      prisma.user.count({ where: { status: "active" } }),
      prisma.exposureBatch.count({ where: { status: { in: ["scheduled", "sending"] } } }),
    ]);
    if (activeRealUsers !== 0 || preexistingSendableBatches !== 0) {
      throw new Error("Synthetic canary requires all real users paused and zero scheduled/sending batches.");
    }

    const users = new PrismaUserRepository(prisma);
    const vocabulary = new PrismaVocabularyRepository(prisma);
    const ensured = await users.ensureUserWithSettings({ telegramUserId, firstName: "Internal canary" });
    const profile = await users.getActiveLearningProfile(ensured.user.id);
    if (!profile || profile.targetLanguage !== "de" || profile.explanationLanguage !== "ko") {
      throw new Error("Synthetic canary did not receive an active de -> ko profile.");
    }

    for (const item of canaryWords) {
      await vocabulary.addVocabulary({
        userId: ensured.user.id,
        learningProfileId: profile.id,
        meaningLanguage: "ko",
        ...item,
      });
    }

    const planner = new DailyExposurePlannerRunner({
      prisma,
      repository: new PrismaExposurePlannerRepository(prisma),
      now,
    });
    const planned = await planner.runOnce();
    if (planned.createdBatchCount !== 1 || planned.plannedWordCount !== canaryWords.length) {
      throw new Error(`Unexpected canary plan: ${JSON.stringify(planned)}`);
    }
    const plannedBatches = await prisma.exposureBatch.findMany({
      where: { status: { in: ["scheduled", "sending"] } },
      select: { id: true, userId: true, scheduledFor: true },
    });
    if (plannedBatches.length !== 1 || plannedBatches[0]?.userId !== ensured.user.id) {
      throw new Error("Synthetic canary found a foreign sendable batch and refused to run the sender.");
    }
    currentNow = plannedBatches[0].scheduledFor;
    tick = 0;

    const sender = new ExposureSender({
      repository: new PrismaExposureSenderRepository(prisma),
      telegram: {
        async sendMessage(chatId, text) {
          sentMessages.push({ chatId: String(chatId), text });
          return { message_id: 900001 };
        },
      },
      lockOwner: "language-noti:synthetic-canary",
      now,
    });
    const sent = await new ExposureSenderRunner(sender).run({ maxBatches: 2 });
    if (sent.sentCount !== 1 || sent.unrecordedCount !== 0 || sentMessages.length !== 1) {
      throw new Error(`Unexpected canary send: ${JSON.stringify(sent)}`);
    }

    const batchId = sent.outcomes.find((outcome) => outcome.status === "sent")?.batchId;
    if (!batchId) throw new Error("Canary sent batch ID is missing.");

    const reviewSource = new PrismaExposureReviewSource(prisma);
    const reviewInput = await reviewSource.getReviewItemsForBatch(batchId, canaryWords.length, telegramUserId);
    if (!reviewInput || !(await reviewSource.markBatchOpened(batchId, telegramUserId, now()))) {
      throw new Error("Canary exposure review source was not available.");
    }

    const reviewRepository = new PrismaReviewRepository(prisma);
    const review = new ReviewService({ repository: reviewRepository, now });
    let action = await review.startSession({
      userId: reviewInput.userId,
      candidates: reviewInput.items,
      requestedCount: canaryWords.length,
      sourceExposureBatchId: batchId,
    });
    while (action.status === "question") {
      const answered = await review.answer({
        sessionId: action.question.sessionId,
        sequence: action.question.sequence,
        result: action.question.sequence === 1 ? "known" : action.question.sequence === 2 ? "unsure" : "unknown",
      });
      if (answered.status !== "reveal") throw new Error("Recall did not transition to meaning reveal.");
      const duplicate = await review.answer({
        sessionId: answered.reveal.sessionId,
        sequence: answered.reveal.sequence,
        result: answered.reveal.answer.result,
      });
      if (duplicate.status !== "reveal") throw new Error("Duplicate recall was not idempotent.");
      action = await review.next({ sessionId: answered.reveal.sessionId, sequence: answered.reveal.sequence });
    }
    if (action.status !== "completed" || action.summary.answeredCount !== canaryWords.length) {
      throw new Error("Canary review did not complete.");
    }

    const batch = await prisma.exposureBatch.findUniqueOrThrow({
      where: { id: batchId },
      include: { items: true, reviewSession: { include: { items: true, answers: true } } },
    });
    if (
      batch.targetLanguageSnapshot !== "de" ||
      batch.explanationLanguageSnapshot !== "ko" ||
      batch.profileRevision !== profile.revision ||
      batch.items.some((item) => item.meaningLanguageSnapshot !== "ko" || !item.displaySnapshot) ||
      batch.reviewSession?.learningProfileId !== profile.id ||
      batch.reviewSession.profileRevision !== profile.revision ||
      batch.reviewSession.targetLanguageSnapshot !== "de" ||
      batch.reviewSession.explanationLanguageSnapshot !== "ko" ||
      batch.reviewSession.items.some(
        (item) => item.meaningLanguageSnapshot !== "ko" || !item.displaySnapshot || !item.rendererVersion,
      ) ||
      batch.reviewSession?.items.some((item) => item.responsePhase !== "advanced") ||
      batch.reviewSession?.answers.length !== canaryWords.length
    ) {
      throw new Error("Canary language, display, or review snapshots are incomplete.");
    }

    console.log(
      JSON.stringify(
        {
          ok: true,
          mode: "synthetic-live-db-no-external-telegram",
          externalTelegramMessages: 0,
          planned,
          sent,
          snapshots: {
            targetLanguage: batch.targetLanguageSnapshot,
            explanationLanguage: batch.explanationLanguageSnapshot,
            profileRevision: batch.profileRevision,
            itemCount: batch.items.length,
            reviewAnswerCount: batch.reviewSession.answers.length,
            reviewPhases: batch.reviewSession.items.map((item) => item.responsePhase),
          },
        },
        null,
        2,
      ),
    );
  } finally {
    await prisma.user.deleteMany({ where: { telegramUserId } });
    await prisma.$disconnect();
  }
}

void main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
