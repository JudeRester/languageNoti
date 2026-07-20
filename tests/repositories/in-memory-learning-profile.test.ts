import { describe, expect, it } from "vitest";
import {
  InMemoryUserRepository,
  InMemoryVocabularyRepository,
} from "../../src/repositories/in-memory-repositories.js";

describe("in-memory learning profile contract", () => {
  it("stores multiple profiles but activates a scheduled switch only on its effective local date", async () => {
    const vocabulary = new InMemoryVocabularyRepository();
    const users = new InMemoryUserRepository(vocabulary);
    const ensured = await users.ensureUserWithSettings({ telegramUserId: "123" });

    await expect(users.getLanguageState(ensured.user.id)).resolves.toEqual({
      active: {
        targetLanguage: "de",
        explanationLanguage: "ko",
        englishFallbackEnabled: false,
      },
      scheduled: null,
    });

    await users.scheduleLanguageSwitch({
      userId: ensured.user.id,
      targetLanguage: "fr",
      explanationLanguage: "ko",
      effectiveDate: "2026-07-21",
    });
    await expect(users.activateScheduledLearningProfile(ensured.user.id, "2026-07-20")).resolves.toMatchObject({
      targetLanguage: "de",
    });
    await expect(users.activateScheduledLearningProfile(ensured.user.id, "2026-07-21")).resolves.toMatchObject({
      targetLanguage: "fr",
      explanationLanguage: "ko",
      status: "active",
    });
  });

  it("keeps English fallback opt-in and manual sense identity on the active profile", async () => {
    const vocabulary = new InMemoryVocabularyRepository();
    const users = new InMemoryUserRepository(vocabulary);
    const ensured = await users.ensureUserWithSettings({ telegramUserId: "123" });

    await users.setEnglishFallback({ userId: ensured.user.id, enabled: true });
    await expect(users.getLanguageState(ensured.user.id)).resolves.toMatchObject({
      active: { englishFallbackEnabled: true },
    });

    await expect(
      vocabulary.addVocabulary({ userId: ensured.user.id, term: "Bank", meaning: "은행" }),
    ).resolves.toMatchObject({ status: "created" });
    await expect(
      vocabulary.addVocabulary({ userId: ensured.user.id, term: "Bank", meaning: "벤치" }),
    ).resolves.toMatchObject({ status: "created" });
    await expect(vocabulary.listActiveVocabulary(ensured.user.id, 10)).resolves.toHaveLength(2);
  });
});
