import type { TelegramProfile } from "../domain/types.js";
import type { UserRepository } from "../repositories/user-repository.js";
import type { VocabularyRepository } from "../repositories/vocabulary-repository.js";
import { getLocalDate } from "../time/local-date.js";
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

export type CommandServiceDependencies = {
  users: UserRepository;
  vocabulary: VocabularyRepository;
  languages?: LearningProfileLanguageRepository;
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
    return {
      text: [
        "Language switch scheduled.",
        "",
        `It takes effect on your next local date: ${effectiveDate}.`,
        "",
        formatLanguageState(state),
      ].join("\n"),
    };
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
    });

    if (result.status === "duplicate") {
      return {
        text: ["Already saved.", "", `${result.item.term} - ${result.item.meaning}`].join("\n"),
      };
    }

    if (result.status === "reactivated") {
      return {
        text: ["Added back.", "", `${result.item.term} - ${result.item.meaning}`, "", "Use /list to see active words."].join("\n"),
      };
    }

    return {
      text: ["Added.", "", `${result.item.term} - ${result.item.meaning}`, "", "Use /list to see active words."].join("\n"),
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
