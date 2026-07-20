import { describe, expect, it } from "vitest";
import { CommandService } from "../../src/bot/command-service.js";
import type {
  LearningProfileLanguageRepository,
  LearningProfileLanguageState,
} from "../../src/bot/language-command.js";
import { InMemoryUserRepository, InMemoryVocabularyRepository } from "../../src/repositories/in-memory-repositories.js";

function createService(languages?: LearningProfileLanguageRepository) {
  const vocabulary = new InMemoryVocabularyRepository();
  const users = new InMemoryUserRepository(vocabulary);
  return new CommandService({ users, vocabulary, ...(languages ? { languages } : {}) });
}

const context = {
  profile: {
    telegramUserId: "123",
    username: "tester",
    firstName: "Test",
  },
  now: new Date("2026-06-12T00:00:00.000Z"),
};

describe("CommandService", () => {
  it("creates a user and returns a lightweight start message", async () => {
    const result = await createService().start(context);
    expect(result.text).toContain("Welcome.");
    expect(result.text).toContain("/add inevitable - impossible to avoid");
    expect(result.text).toContain("/language");
  });

  it("adds and lists vocabulary", async () => {
    const service = createService();
    await service.add(context, "/add inevitable - impossible to avoid");

    const list = await service.list(context);
    expect(list.text).toContain("inevitable - impossible to avoid");
  });

  it("reports duplicate vocabulary without creating another item", async () => {
    const service = createService();
    await service.add(context, "/add inevitable - impossible to avoid");

    const duplicate = await service.add(context, "/add inevitable - impossible to avoid");
    expect(duplicate.text).toContain("inevitable - impossible to avoid");
  });

  it("removes active vocabulary and can add it back", async () => {
    const service = createService();
    await service.add(context, "/add inevitable - impossible to avoid");

    const removed = await service.remove(context, "/remove inevitable");
    expect(removed.text).toContain("Removed from active words.");
    expect((await service.list(context)).text).not.toContain("inevitable - impossible to avoid");
    expect((await service.today(context)).text).toContain("Active words: 0");

    const readded = await service.add(context, "/add inevitable - impossible to avoid");
    expect(readded.text).toContain("Added back.");
    expect((await service.list(context)).text).toContain("inevitable - impossible to avoid");
    expect((await service.today(context)).text).toContain("Active words: 1");
  });

  it("reports missing active vocabulary when removing", async () => {
    const service = createService();

    expect((await service.remove(context, "/remove missing")).text).toContain("I could not find that active word.");
    expect((await service.remove(context, "/remove")).text).toContain("Send a word to remove like this:");
  });

  it("shows today skeleton without a daily state", async () => {
    const service = createService();
    await service.start(context);

    const today = await service.today(context);
    expect(today.text).toContain("Target: 10");
    expect(today.text).toContain("Exposed: 0");
  });

  it("shows and updates core settings", async () => {
    const service = createService();
    await service.start(context);

    expect((await service.settings(context, "/settings")).text).toContain("N/day: 10");
    expect((await service.settings(context, "/settings n 15")).text).toContain("N/day: 15");
    expect((await service.settings(context, "/settings window 08:30 20:00")).text).toContain("Window: 08:30-20:00");
    expect((await service.settings(context, "/settings pings 3")).text).toContain("Max pings/day: 3");

    const today = await service.today(context);
    expect(today.text).toContain("Target: 15");
  });

  it("rejects invalid settings updates", async () => {
    const service = createService();
    await service.start(context);

    expect((await service.settings(context, "/settings n 0")).text).toContain("I could not update settings.");
    expect((await service.settings(context, "/settings window 21:00 09:00")).text).toContain("I could not update settings.");
    expect((await service.settings(context, "/settings pings 0")).text).toContain("I could not update settings.");
  });

  it("pauses and resumes notifications", async () => {
    const service = createService();
    await service.start(context);

    expect((await service.pause(context)).text).toContain("paused");
    expect((await service.today(context)).text).toContain("Notifications: paused");
    expect((await service.resume(context)).text).toContain("active");
  });

  it("shows the active and scheduled language profile", async () => {
    const languages = new FakeLanguageRepository();
    const text = (await createService(languages).language(context, "/language")).text;

    expect(text).toContain("Active: de -> ko");
    expect(text).toContain("Scheduled: none");
  });

  it("schedules a switch for the next date in the user's timezone", async () => {
    const languages = new FakeLanguageRepository();
    const text = (
      await createService(languages).language(
        { ...context, now: new Date("2026-06-12T14:59:00.000Z") },
        "/language switch fr ko",
      )
    ).text;

    expect(text).toContain("2026-06-13");
    expect(languages.state.scheduled).toMatchObject({
      targetLanguage: "fr",
      explanationLanguage: "ko",
      effectiveDate: "2026-06-13",
    });
  });

  it("uses the next local date across the UTC boundary", async () => {
    const languages = new FakeLanguageRepository();
    const text = (
      await createService(languages).language(
        { ...context, now: new Date("2026-06-12T15:01:00.000Z") },
        "/language switch fr ko",
      )
    ).text;

    expect(text).toContain("2026-06-14");
  });

  it("requires explicit opt-in and an active profile for English fallback", async () => {
    const languages = new FakeLanguageRepository();
    expect((await createService(languages).language(context, "/language fallback en on")).text).toContain(
      "enabled by opt-in",
    );
    expect(languages.state.active?.englishFallbackEnabled).toBe(true);
    expect((await createService(languages).language(context, "/language fallback en off")).text).toContain(
      "fallback disabled",
    );
    expect(languages.state.active?.englishFallbackEnabled).toBe(false);

    languages.state.active = null;
    expect((await createService(languages).language(context, "/language fallback en on")).text).toContain(
      "Choose a learning language first",
    );
  });

  it("reports invalid language commands and a runtime without profile storage", async () => {
    expect((await createService().language(context, "/language switch german ko")).text).toContain(
      "2- or 3-letter ISO language code",
    );
    expect((await createService().language(context, "/language")).text).toContain("not available in this runtime yet");
  });
});

class FakeLanguageRepository implements LearningProfileLanguageRepository {
  state: LearningProfileLanguageState = {
    active: { targetLanguage: "de", explanationLanguage: "ko", englishFallbackEnabled: false },
    scheduled: null,
  };

  async getLanguageState(): Promise<LearningProfileLanguageState> {
    return structuredClone(this.state);
  }

  async scheduleLanguageSwitch(input: {
    targetLanguage: string;
    explanationLanguage: string;
    effectiveDate: `${number}-${number}-${number}`;
  }): Promise<LearningProfileLanguageState> {
    this.state.scheduled = {
      targetLanguage: input.targetLanguage,
      explanationLanguage: input.explanationLanguage,
      englishFallbackEnabled: false,
      effectiveDate: input.effectiveDate,
    };
    return this.getLanguageState();
  }

  async setEnglishFallback(input: { enabled: boolean }): Promise<LearningProfileLanguageState> {
    if (!this.state.active) {
      throw new Error("No active profile");
    }
    this.state.active.englishFallbackEnabled = input.enabled;
    return this.getLanguageState();
  }
}
