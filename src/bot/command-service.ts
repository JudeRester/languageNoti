import type { TelegramProfile } from "../domain/types.js";
import type { UserRepository } from "../repositories/user-repository.js";
import type { VocabularyRepository } from "../repositories/vocabulary-repository.js";
import { getLocalDate } from "../time/local-date.js";
import { calculateBatchSize } from "../scheduler/planner.js";
import { loadCorpusLexemes, type CorpusLexeme } from "../corpus/corpus-lexicon.js";
import { formatHelpMessage, formatStartMessage, formatTodaySummary, formatVocabularyList } from "./messages.js";
import { parseAddCommand } from "./parse-add-command.js";
import { parseRemoveCommand } from "./parse-remove-command.js";
import { formatSettings, formatSettingsError, parseSettingsCommand } from "./settings-command.js";
import {
  formatLanguageError,
  formatLanguageState,
  parseLanguageCommand,
  type LearningProfileLanguageRepository,
} from "./language-command.js";

export type CommandContext = {
  profile: TelegramProfile;
  now: Date;
};

export type CommandResult = {
  text: string;
};

/**
 * Optional corpus auto-seeding configuration. When enabled, switching to a
 * language pair that has a LOCAL corpus seeds those words into the user's
 * vocabulary. Seed glosses are research-only (unreviewed), so this is opt-in and
 * always surfaces a warning to the user.
 */
export type CorpusAutoAddConfig = {
  enabled: boolean;
  /** Cap the number of words auto-added per switch. */
  maxWords?: number;
  /** Injectable loader (defaults to the local seed loader). */
  load?: (input: { targetLanguage: string; explanationLanguage: string }) => CorpusLexeme[];
};

export type CommandServiceDependencies = {
  users: UserRepository;
  vocabulary: VocabularyRepository;
  languages?: LearningProfileLanguageRepository;
  corpusAutoAdd?: CorpusAutoAddConfig;
};

export class CommandService {
  constructor(private readonly dependencies: CommandServiceDependencies) {}

  async start(context: CommandContext): Promise<CommandResult> {
    const result = await this.dependencies.users.ensureUserWithSettings(context.profile);
    return {
      text: formatStartMessage(result),
    };
  }

  async help(): Promise<CommandResult> {
    return { text: formatHelpMessage() };
  }

  async language(context: CommandContext, input: string): Promise<CommandResult> {
    const user = await this.dependencies.users.ensureUserWithSettings(context.profile);
    const parsed = parseLanguageCommand(input);
    if (!parsed.ok) {
      return { text: formatLanguageError() };
    }

    const languages = this.dependencies.languages;
    if (!languages) {
      return {
        text: "Language profiles are not available in this runtime yet. Please try again after the database update.",
      };
    }

    if (parsed.action === "show") {
      return { text: formatLanguageState(await languages.getLanguageState(user.user.id)) };
    }

    if (parsed.action === "fallback") {
      const current = await languages.getLanguageState(user.user.id);
      if (!current.active) {
        return {
          text: ["Choose a learning language first.", "", "/language switch de ko"].join("\n"),
        };
      }
      const state = await languages.setEnglishFallback({ userId: user.user.id, enabled: parsed.enabled });
      return {
        text: [
          parsed.enabled ? "English fallback enabled by opt-in." : "English fallback disabled.",
          "",
          formatLanguageState(state),
        ].join("\n"),
      };
    }

    const effectiveDate = nextLocalDate(context.now, user.user.timezone);
    const state = await languages.scheduleLanguageSwitch({
      userId: user.user.id,
      targetLanguage: parsed.targetLanguage,
      explanationLanguage: parsed.explanationLanguage,
      effectiveDate,
    });

    const corpusNote = await this.maybeAutoAddCorpus(user.user.id, parsed.targetLanguage, parsed.explanationLanguage);

    return {
      text: [
        "Language switch scheduled.",
        "",
        `It takes effect on your next local date: ${effectiveDate}.`,
        ...(corpusNote ? ["", corpusNote] : []),
        "",
        formatLanguageState(state),
      ].join("\n"),
    };
  }

  /**
   * When corpus auto-add is enabled and a LOCAL corpus exists for the chosen
   * language pair, seed those words into the user's vocabulary. Returns a
   * user-facing note (including a research-only warning) or null when nothing
   * was added. Never throws — a corpus problem must not break a language switch.
   */
  private async maybeAutoAddCorpus(
    userId: string,
    targetLanguage: string,
    explanationLanguage: string,
  ): Promise<string | null> {
    const config = this.dependencies.corpusAutoAdd;
    if (!config?.enabled) {
      return null;
    }
    try {
      const load = config.load ?? ((input) => loadCorpusLexemes(input));
      const lexemes = load({ targetLanguage, explanationLanguage });
      if (lexemes.length === 0) {
        return null;
      }
      const cap = config.maxWords ?? lexemes.length;
      const selected = lexemes.slice(0, cap);
      let added = 0;
      let researchOnly = false;
      for (const lexeme of selected) {
        if (lexeme.researchOnly) researchOnly = true;
        const result = await this.dependencies.vocabulary.addVocabulary({
          userId,
          term: lexeme.term,
          meaning: lexeme.meaning,
          meaningLanguage: explanationLanguage,
          ...(lexeme.article ? { article: lexeme.article } : {}),
          ...(lexeme.exampleText ? { exampleText: lexeme.exampleText, exampleLanguage: targetLanguage } : {}),
          corpus: {
            releaseId: lexeme.releaseId,
            senseId: lexeme.senseId,
            selectedGlossId: lexeme.selectedGlossId,
          },
        });
        if (result.status === "created" || result.status === "reactivated") {
          added += 1;
        }
      }
      const lines = [
        `Added ${added} ${targetLanguage}->${explanationLanguage} words from the corpus.`,
      ];
      if (researchOnly) {
        lines.push(
          "Note: these come from a research-only corpus and are not human-reviewed yet. Verify meanings before relying on them.",
        );
      }
      return lines.join("\n");
    } catch {
      return null;
    }
  }

  async add(context: CommandContext, input: string): Promise<CommandResult> {
    const user = await this.dependencies.users.ensureUserWithSettings(context.profile);
    const parsed = parseAddCommand(input);

    if (!parsed.ok) {
      return {
        text: ["Send a word like this:", "", "/add inevitable - impossible to avoid", "", "Short meanings are fine."].join("\n"),
      };
    }

    const result = await this.dependencies.vocabulary.addVocabulary({
      userId: user.user.id,
      term: parsed.term,
      meaning: parsed.meaning,
      ...(parsed.article ? { article: parsed.article } : {}),
      ...(parsed.example ? { exampleText: parsed.example } : {}),
    });

    const displayTerm = result.item.article ? `${result.item.article} ${result.item.term}` : result.item.term;
    const exampleLine = result.item.exampleText ? ["", `예: ${result.item.exampleText}`] : [];

    if (result.status === "duplicate") {
      return {
        text: ["Already saved.", "", `${displayTerm} - ${result.item.meaning}`, ...exampleLine].join("\n"),
      };
    }

    if (result.status === "reactivated") {
      return {
        text: ["Added back.", "", `${displayTerm} - ${result.item.meaning}`, ...exampleLine, "", "Use /list to see active words."].join("\n"),
      };
    }

    return {
      text: ["Added.", "", `${displayTerm} - ${result.item.meaning}`, ...exampleLine, "", "Use /list to see active words."].join("\n"),
    };
  }

  async remove(context: CommandContext, input: string): Promise<CommandResult> {
    const user = await this.dependencies.users.ensureUserWithSettings(context.profile);
    const parsed = parseRemoveCommand(input);

    if (!parsed.ok) {
      return {
        text: ["Send a word to remove like this:", "", "/remove inevitable", "", "This hides it from future planning."].join("\n"),
      };
    }

    const result = await this.dependencies.vocabulary.archiveVocabulary({
      userId: user.user.id,
      term: parsed.term,
    });

    if (result.status === "not_found") {
      return {
        text: ["I could not find that active word.", "", "Use /list to see active words."].join("\n"),
      };
    }

    return {
      text: ["Removed from active words.", "", `${result.item.term} - ${result.item.meaning}`, "", "Existing scheduled messages may still include it."].join("\n"),
    };
  }

  async list(context: CommandContext): Promise<CommandResult> {
    const user = await this.dependencies.users.ensureUserWithSettings(context.profile);
    const items = await this.dependencies.vocabulary.listActiveVocabulary(user.user.id, 20);
    return { text: formatVocabularyList(items) };
  }

  async today(context: CommandContext): Promise<CommandResult> {
    const user = await this.dependencies.users.ensureUserWithSettings(context.profile);
    const learningDate = getLocalDate(context.now, user.user.timezone);
    const summary = await this.dependencies.users.getTodaySummary(user.user.id, learningDate);
    return { text: formatTodaySummary(summary) };
  }

  async settings(context: CommandContext, input: string): Promise<CommandResult> {
    const user = await this.dependencies.users.ensureUserWithSettings(context.profile);
    const parsed = parseSettingsCommand(input);
    if (!parsed.ok) {
      if (parsed.reason === "empty_update") {
        return { text: formatSettings(user.settings) };
      }
      return { text: formatSettingsError() };
    }

    // Enforce: review words per session cannot exceed words shown per ping.
    // Compute the effective words/ping and review count from current settings
    // merged with this update, so either field can be the one being changed.
    const current = user.settings;
    const effectiveTarget = parsed.update.dailyTargetCount ?? current.dailyTargetCount;
    const effectivePings = parsed.update.maxPingsPerDay ?? current.maxPingsPerDay;
    const effectiveOverride =
      parsed.update.batchSizeOverride !== undefined ? parsed.update.batchSizeOverride : current.batchSizeOverride;
    const wordsPerPing = calculateBatchSize(effectiveTarget, effectivePings, effectiveOverride);
    const effectiveReview = parsed.update.reviewCount ?? current.reviewCount;
    if (effectiveReview > wordsPerPing) {
      return {
        text: [
          `Review words (${effectiveReview}) cannot exceed words per ping (${wordsPerPing}).`,
          "",
          `Lower review with "/settings review ${wordsPerPing}" or raise words/ping with "/settings batch ${effectiveReview}".`,
        ].join("\n"),
      };
    }

    const settings = await this.dependencies.users.updateSettings(user.user.id, parsed.update);
    return { text: ["Settings updated.", "", formatSettings(settings)].join("\n") };
  }

  async pause(context: CommandContext): Promise<CommandResult> {
    const user = await this.dependencies.users.ensureUserWithSettings(context.profile);
    await this.dependencies.users.setUserStatus(user.user.id, "paused");
    return {
      text: "Notifications paused.\n\nUse /resume when you want them again.",
    };
  }

  async resume(context: CommandContext): Promise<CommandResult> {
    const user = await this.dependencies.users.ensureUserWithSettings(context.profile);
    await this.dependencies.users.setUserStatus(user.user.id, "active");
    return {
      text: "Notifications active again.\n\nI will keep it light.",
    };
  }
}

function nextLocalDate(now: Date, timezone: string) {
  const today = getLocalDate(now, timezone);
  const date = new Date(`${today}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10) as ReturnType<typeof getLocalDate>;
}
