import { describe, expect, it } from "vitest";
import { classifyTelegramError } from "../../src/telegram/send-wrapper.js";

describe("classifyTelegramError", () => {
  it("classifies blocked users", () => {
    expect(classifyTelegramError({ error_code: 403, description: "Forbidden: bot was blocked by the user" })).toMatchObject({
      ok: false,
      reason: "blocked",
    });
  });

  it("classifies rate limits", () => {
    expect(classifyTelegramError({ error_code: 429, description: "Too Many Requests", parameters: { retry_after: 12 } })).toEqual({
      ok: false,
      reason: "rate_limited",
      error: "Too Many Requests",
      retryAfterSeconds: 12,
    });
  });
});
