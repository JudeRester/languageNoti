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
    expect(result.text).toContain("하루 10개");
    expect(result.text).toContain("/add inevitable - 피할 수 없는");
  });

  it("adds and lists vocabulary", async () => {
    const service = createService();
    await service.add(context, "/add inevitable - 피할 수 없는");

    const list = await service.list(context);
    expect(list.text).toContain("inevitable - 피할 수 없는");
  });

  it("reports duplicate vocabulary without creating another item", async () => {
    const service = createService();
    await service.add(context, "/add inevitable - 피할 수 없는");

    const duplicate = await service.add(context, "/add inevitable - 불가피한");
    expect(duplicate.text).toContain("이미 등록된 단어");
    expect(duplicate.text).toContain("피할 수 없는");
  });

  it("shows today skeleton without a daily state", async () => {
    const service = createService();
    await service.start(context);

    const today = await service.today(context);
    expect(today.text).toContain("오늘 목표: 10개");
    expect(today.text).toContain("오늘 본 단어: 0개");
  });

  it("pauses and resumes notifications", async () => {
    const service = createService();
    await service.start(context);

    expect((await service.pause(context)).text).toContain("잠시 멈췄어요");
    expect((await service.today(context)).text).toContain("알림 상태: 쉬는 중");
    expect((await service.resume(context)).text).toContain("알림을 다시 켰어요");
  });
});
