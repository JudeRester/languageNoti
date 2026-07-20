import { describe, expect, it } from "vitest";
import { formatLanguageState, parseLanguageCommand } from "../../src/bot/language-command.js";

describe("parseLanguageCommand", () => {
  it("shows the current language profile", () => {
    expect(parseLanguageCommand("/language")).toEqual({ ok: true, action: "show" });
    expect(parseLanguageCommand("/language@langti_bot")).toEqual({ ok: true, action: "show" });
  });

  it("parses and normalizes a scheduled language switch", () => {
    expect(parseLanguageCommand("/language switch DE ko")).toEqual({
      ok: true,
      action: "switch",
      targetLanguage: "de",
      explanationLanguage: "ko",
    });
  });

  it("only accepts explicit English fallback opt-in or opt-out", () => {
    expect(parseLanguageCommand("/language fallback en on")).toEqual({ ok: true, action: "fallback", enabled: true });
    expect(parseLanguageCommand("/language fallback EN off")).toEqual({ ok: true, action: "fallback", enabled: false });
    expect(parseLanguageCommand("/language fallback de on")).toEqual({ ok: false });
    expect(parseLanguageCommand("/language fallback en yes")).toEqual({ ok: false });
  });

  it("rejects malformed or non-ISO-like language codes", () => {
    expect(parseLanguageCommand("/language switch german korean")).toEqual({ ok: false });
    expect(parseLanguageCommand("/language switch d ko")).toEqual({ ok: false });
    expect(parseLanguageCommand("/language switch de ko extra")).toEqual({ ok: false });
  });
});

describe("formatLanguageState", () => {
  it("shows active, fallback, and scheduled profile state", () => {
    const text = formatLanguageState({
      active: { targetLanguage: "de", explanationLanguage: "ko", englishFallbackEnabled: false },
      scheduled: {
        targetLanguage: "fr",
        explanationLanguage: "ko",
        englishFallbackEnabled: false,
        effectiveDate: "2026-06-13",
      },
    });

    expect(text).toContain("Active: de -> ko");
    expect(text).toContain("English fallback: off");
    expect(text).toContain("Scheduled: fr -> ko from 2026-06-13");
  });
});
