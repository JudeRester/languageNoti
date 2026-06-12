import type { PrismaClient } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { PrismaVocabularyRepository } from "../../src/repositories/prisma-repositories.js";

describe("PrismaVocabularyRepository", () => {
  it("reactivates an archived duplicate on add", async () => {
    const updateCalls: unknown[] = [];
    const repository = new PrismaVocabularyRepository(
      fakePrisma({
        vocabularyItemCreate: async () => {
          throw { code: "P2002" };
        },
        vocabularyItemFindUniqueOrThrow: async () => makeVocabulary({ status: "archived" }),
        vocabularyItemUpdate: async (input) => {
          updateCalls.push(input);
          return makeVocabulary({ term: "Inevitable", meaning: "unavoidable", status: "active" });
        },
      }),
    );

    await expect(
      repository.addVocabulary({
        userId: "user_1",
        term: "Inevitable",
        meaning: "unavoidable",
      }),
    ).resolves.toMatchObject({
      status: "reactivated",
      item: {
        term: "Inevitable",
        meaning: "unavoidable",
        status: "active",
      },
    });

    expect(updateCalls[0]).toMatchObject({
      where: { id: "vocab_1" },
      data: {
        term: "Inevitable",
        meaning: "unavoidable",
        status: "active",
      },
    });
  });

  it("archives active vocabulary by normalized term", async () => {
    const findUniqueCalls: unknown[] = [];
    const updateCalls: unknown[] = [];
    const repository = new PrismaVocabularyRepository(
      fakePrisma({
        vocabularyItemFindUnique: async (input) => {
          findUniqueCalls.push(input);
          return makeVocabulary();
        },
        vocabularyItemUpdate: async (input) => {
          updateCalls.push(input);
          return makeVocabulary({ status: "archived" });
        },
      }),
    );

    await expect(repository.archiveVocabulary({ userId: "user_1", term: " Inevitable " })).resolves.toMatchObject({
      status: "archived",
      item: {
        status: "archived",
      },
    });

    expect(findUniqueCalls[0]).toMatchObject({
      where: {
        userId_normalizedTerm: {
          userId: "user_1",
          normalizedTerm: "inevitable",
        },
      },
    });
    expect(updateCalls[0]).toMatchObject({
      where: { id: "vocab_1" },
      data: { status: "archived" },
    });
  });

  it("does not archive missing or already archived vocabulary", async () => {
    await expect(
      new PrismaVocabularyRepository(
        fakePrisma({
          vocabularyItemFindUnique: async () => null,
        }),
      ).archiveVocabulary({ userId: "user_1", term: "missing" }),
    ).resolves.toEqual({ status: "not_found" });

    await expect(
      new PrismaVocabularyRepository(
        fakePrisma({
          vocabularyItemFindUnique: async () => makeVocabulary({ status: "archived" }),
        }),
      ).archiveVocabulary({ userId: "user_1", term: "inevitable" }),
    ).resolves.toEqual({ status: "not_found" });
  });
});

function fakePrisma(overrides: {
  vocabularyItemCreate?: (input: unknown) => Promise<unknown>;
  vocabularyItemFindUnique?: (input: unknown) => Promise<unknown>;
  vocabularyItemFindUniqueOrThrow?: (input: unknown) => Promise<unknown>;
  vocabularyItemUpdate?: (input: unknown) => Promise<unknown>;
}): PrismaClient {
  return {
    vocabularyItem: {
      create: overrides.vocabularyItemCreate ?? (async () => makeVocabulary()),
      findUnique: overrides.vocabularyItemFindUnique ?? (async () => makeVocabulary()),
      findUniqueOrThrow: overrides.vocabularyItemFindUniqueOrThrow ?? (async () => makeVocabulary()),
      update: overrides.vocabularyItemUpdate ?? (async () => makeVocabulary()),
    },
  } as unknown as PrismaClient;
}

function makeVocabulary(input: { term?: string; meaning?: string; status?: "active" | "archived" } = {}) {
  return {
    id: "vocab_1",
    userId: "user_1",
    term: input.term ?? "inevitable",
    normalizedTerm: "inevitable",
    meaning: input.meaning ?? "impossible to avoid",
    status: input.status ?? "active",
  };
}
