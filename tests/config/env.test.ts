import { describe, expect, it } from "vitest";
import { loadEnv } from "../../src/config/env.js";

describe("loadEnv", () => {
  it("loads required environment variables", () => {
    expect(
      loadEnv({
        APP_ENV: "test",
        DATABASE_URL: "postgresql://example",
        TELEGRAM_BOT_TOKEN: "token",
      }),
    ).toEqual({
      appEnv: "test",
      databaseUrl: "postgresql://example",
      telegramBotToken: "token",
    });
  });

  it("fails loudly when required values are missing", () => {
    expect(() => loadEnv({ APP_ENV: "test" })).toThrow(/DATABASE_URL/);
  });
});
