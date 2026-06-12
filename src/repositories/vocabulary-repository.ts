import type { VocabularyItemRecord } from "../domain/types.js";

export type AddVocabularyResult =
  | {
      status: "created";
      item: VocabularyItemRecord;
    }
  | {
      status: "reactivated";
      item: VocabularyItemRecord;
    }
  | {
      status: "duplicate";
      item: VocabularyItemRecord;
    };

export type ArchiveVocabularyResult =
  | {
      status: "archived";
      item: VocabularyItemRecord;
    }
  | {
      status: "not_found";
    };

export type VocabularyRepository = {
  addVocabulary(input: { userId: string; term: string; meaning: string }): Promise<AddVocabularyResult>;
  archiveVocabulary(input: { userId: string; term: string }): Promise<ArchiveVocabularyResult>;
  listActiveVocabulary(userId: string, limit: number): Promise<VocabularyItemRecord[]>;
};
