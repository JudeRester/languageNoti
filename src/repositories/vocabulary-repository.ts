import type { VocabularyItemRecord } from "../domain/types.js";

export type AddVocabularyResult =
  | {
      status: "created";
      item: VocabularyItemRecord;
    }
  | {
      status: "duplicate";
      item: VocabularyItemRecord;
    };

export type VocabularyRepository = {
  addVocabulary(input: { userId: string; term: string; meaning: string }): Promise<AddVocabularyResult>;
  listActiveVocabulary(userId: string, limit: number): Promise<VocabularyItemRecord[]>;
};
