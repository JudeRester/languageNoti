import type { VocabularyItemRecord } from "../domain/types.js";

export type AddVocabularyInput = {
  userId: string;
  learningProfileId?: string;
  term: string;
  meaning: string;
  meaningLanguage?: string;
  article?: string | null;
  exampleText?: string | null;
  exampleLanguage?: string | null;
  corpus?: {
    releaseId: string;
    senseId: string;
    selectedGlossId?: string;
  };
  customSenseKey?: string;
};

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
  addVocabulary(input: AddVocabularyInput): Promise<AddVocabularyResult>;
  archiveVocabulary(input: { userId: string; term: string; learningProfileId?: string }): Promise<ArchiveVocabularyResult>;
  listActiveVocabulary(userId: string, limit: number, learningProfileId?: string): Promise<VocabularyItemRecord[]>;
};
