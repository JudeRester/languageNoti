import { describe, expect, it } from "vitest";
import { CommandService } from "../../src/bot/command-service.js";
import { InMemoryUserRepository, InMemoryVocabularyRepository } from "../../src/repositories/in-memory-repositories.js";

function createService() {
  const vocabulary = new InMemoryVocabularyRepository();
  const users = new InMemoryUserRepository(vocabulary);
  return new CommandService({ users, vocabulary });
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

    const duplicate = await service.add(context, "/add inevitable - unavoidable");
    expect(duplicate.text).toContain("inevitable - impossible to avoid");
  });

  it("removes active vocabulary and can add it back", async () => {
    const service = createService();
    await service.add(context, "/add inevitable - impossible to avoid");

    const removed = await service.remove(context, "/remove inevitable");
    expect(removed.text).toContain("Removed from active words.");
    expect((await service.list(context)).text).not.toContain("inevitable - impossible to avoid");
    expect((await service.today(context)).text).toContain("Active words: 0");

    const readded = await service.add(context, "/add inevitable - unavoidable");
    expect(readded.text).toContain("Added back.");
    expect((await service.list(context)).text).toContain("inevitable - unavoidable");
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
});
