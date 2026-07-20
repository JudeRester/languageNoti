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
    const findFirstCalls: unknown[] = [];
    const updateCalls: unknown[] = [];
    const repository = new PrismaVocabularyRepository(
      fakePrisma({
        vocabularyItemFindFirst: async (input) => {
          findFirstCalls.push(input);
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

    expect(findFirstCalls[0]).toMatchObject({
      where: {
        userId: "user_1",
        learningProfileId: "profile_1",
        normalizedTerm: "inevitable",
        status: "active",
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
          vocabularyItemFindFirst: async () => null,
        }),
      ).archiveVocabulary({ userId: "user_1", term: "missing" }),
    ).resolves.toEqual({ status: "not_found" });

    await expect(
      new PrismaVocabularyRepository(
        fakePrisma({
          vocabularyItemFindFirst: async () => null,
        }),
      ).archiveVocabulary({ userId: "user_1", term: "inevitable" }),
    ).resolves.toEqual({ status: "not_found" });
  });
});

function fakePrisma(overrides: {
  vocabularyItemCreate?: (input: unknown) => Promise<unknown>;
  vocabularyItemFindFirst?: (input: unknown) => Promise<unknown>;
  vocabularyItemFindUniqueOrThrow?: (input: unknown) => Promise<unknown>;
  vocabularyItemUpdate?: (input: unknown) => Promise<unknown>;
}): PrismaClient {
  return {
    learningProfile: {
      findFirst: async () => makeLearningProfile(),
    },
    vocabularyItem: {
      create: overrides.vocabularyItemCreate ?? (async () => makeVocabulary()),
      findFirst: overrides.vocabularyItemFindFirst ?? (async () => makeVocabulary()),
      findUniqueOrThrow: overrides.vocabularyItemFindUniqueOrThrow ?? (async () => makeVocabulary()),
      update: overrides.vocabularyItemUpdate ?? (async () => makeVocabulary()),
    },
  } as unknown as PrismaClient;
}

function makeVocabulary(input: { term?: string; meaning?: string; status?: "active" | "archived" } = {}) {
  return {
    id: "vocab_1",
    userId: "user_1",
    learningProfileId: "profile_1",
    term: input.term ?? "inevitable",
    normalizedTerm: "inevitable",
    meaning: input.meaning ?? "impossible to avoid",
    meaningLanguage: "ko",
    sourceType: "manual",
    identityType: "custom_sense",
    identityKey: "custom:inevitable:test",
    corpusReleaseId: null,
    corpusSenseId: null,
    selectedGlossId: null,
    status: input.status ?? "active",
  };
}

function makeLearningProfile() {
  return {
    id: "profile_1",
    userId: "user_1",
    targetLanguage: "de",
    explanationLanguage: "ko",
    fallbackLanguage: null,
    fallbackOptIn: false,
    revision: 1,
    dailyTargetCount: 10,
    carryoverEnabled: true,
    scheduledActivationOn: null,
    status: "active",
  };
}
