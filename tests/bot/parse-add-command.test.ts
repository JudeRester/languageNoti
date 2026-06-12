import { describe, expect, it } from "vitest";
import { parseAddCommand } from "../../src/bot/parse-add-command.js";

describe("parseAddCommand", () => {
  it("parses a term and meaning", () => {
    expect(parseAddCommand("/add inevitable - 피할 수 없는")).toEqual({
      ok: true,
      term: "inevitable",
      meaning: "피할 수 없는",
    });
  });

  it("rejects missing meanings", () => {
    expect(parseAddCommand("/add inevitable")).toEqual({ ok: false });
  });
});
