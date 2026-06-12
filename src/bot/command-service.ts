import type { TelegramProfile } from "../domain/types.js";
import type { UserRepository } from "../repositories/user-repository.js";
import type { VocabularyRepository } from "../repositories/vocabulary-repository.js";
import { getLocalDate } from "../time/local-date.js";
import { formatHelpMessage, formatStartMessage, formatTodaySummary, formatVocabularyList } from "./messages.js";
import { parseAddCommand } from "./parse-add-command.js";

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

  async add(context: CommandContext, input: string): Promise<CommandResult> {
    const user = await this.dependencies.users.ensureUserWithSettings(context.profile);
    const parsed = parseAddCommand(input);

    if (!parsed.ok) {
      return {
        text: [
          "단어를 이렇게 보내주세요.",
          "",
          "/add inevitable - 피할 수 없는",
          "",
          "뜻은 짧게 적어도 괜찮아요.",
        ].join("\n"),
      };
    }

    const result = await this.dependencies.vocabulary.addVocabulary({
      userId: user.user.id,
      term: parsed.term,
      meaning: parsed.meaning,
    });

    if (result.status === "duplicate") {
      return {
        text: [`이미 등록된 단어예요.`, "", `${result.item.term} - ${result.item.meaning}`].join("\n"),
      };
    }

    return {
      text: [`추가했어요.`, "", `${result.item.term} - ${result.item.meaning}`, "", "/list에서 등록한 단어를 볼 수 있어요."].join("\n"),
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

  async pause(context: CommandContext): Promise<CommandResult> {
    const user = await this.dependencies.users.ensureUserWithSettings(context.profile);
    await this.dependencies.users.setUserStatus(user.user.id, "paused");
    return {
      text: "알림을 잠시 멈췄어요.\n\n원할 때 /resume으로 다시 받을 수 있어요.",
    };
  }

  async resume(context: CommandContext): Promise<CommandResult> {
    const user = await this.dependencies.users.ensureUserWithSettings(context.profile);
    await this.dependencies.users.setUserStatus(user.user.id, "active");
    return {
      text: "알림을 다시 켰어요.\n\n오늘은 가능한 만큼만 가볍게 이어갈게요.",
    };
  }
}
