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

  it("splits a known leading article from the term", () => {
    expect(parseAddCommand("/add der Apfel - 사과")).toEqual({
      ok: true,
      term: "Apfel",
      meaning: "사과",
      article: "der",
    });
  });

  it("parses an example after a pipe", () => {
    expect(parseAddCommand("/add Apfel - 사과 | Der Apfel ist rot.")).toEqual({
      ok: true,
      term: "Apfel",
      meaning: "사과",
      example: "Der Apfel ist rot.",
    });
  });

  it("parses both a leading article and an example", () => {
    expect(parseAddCommand("/add die Birne - 배 | Die Birne schmeckt süß.")).toEqual({
      ok: true,
      term: "Birne",
      meaning: "배",
      article: "die",
      example: "Die Birne schmeckt süß.",
    });
  });

  it("does not treat a non-article first word as an article", () => {
    expect(parseAddCommand("/add New York - 뉴욕")).toEqual({
      ok: true,
      term: "New York",
      meaning: "뉴욕",
    });
  });

  it("keeps a bare article-only term intact (no term left to split)", () => {
    // "der" alone as the whole term must not be stripped to an empty term.
    expect(parseAddCommand("/add der - 관사")).toEqual({
      ok: true,
      term: "der",
      meaning: "관사",
    });
  });
});
