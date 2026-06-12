import { describe, expect, it } from "vitest";
import { parseRemoveCommand } from "../../src/bot/parse-remove-command.js";

describe("parseRemoveCommand", () => {
  it("parses remove and archive terms", () => {
    expect(parseRemoveCommand("/remove inevitable")).toEqual({ ok: true, term: "inevitable" });
    expect(parseRemoveCommand("/archive subtle point")).toEqual({ ok: true, term: "subtle point" });
    expect(parseRemoveCommand("/remove@my_bot maintain")).toEqual({ ok: true, term: "maintain" });
  });

  it("rejects empty input", () => {
    expect(parseRemoveCommand("/remove")).toEqual({ ok: false });
    expect(parseRemoveCommand("/archive   ")).toEqual({ ok: false });
  });
});
