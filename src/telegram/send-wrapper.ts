export type TelegramSendSuccess = {
  ok: true;
  telegramMessageId: string;
};

export type TelegramSendFailureReason = "blocked" | "rate_limited" | "network" | "unknown";

export type TelegramSendFailure = {
  ok: false;
  reason: TelegramSendFailureReason;
  error: string;
  retryAfterSeconds?: number;
};

export type TelegramSendResult = TelegramSendSuccess | TelegramSendFailure;

export type TelegramMessagePayload = {
  chatId: string | number;
  text: string;
  replyMarkup?: unknown;
};

export type TelegramApiLike = {
  sendMessage(
    chatId: string | number,
    text: string,
    options?: { reply_markup?: unknown },
  ): Promise<{ message_id: number }>;
};

export async function sendTelegramMessage(
  api: TelegramApiLike,
  payload: TelegramMessagePayload,
): Promise<TelegramSendResult> {
  try {
    const message = await api.sendMessage(payload.chatId, payload.text, {
      reply_markup: payload.replyMarkup,
    });

    return {
      ok: true,
      telegramMessageId: String(message.message_id),
    };
  } catch (error) {
    return classifyTelegramError(error);
  }
}

export function classifyTelegramError(error: unknown): TelegramSendFailure {
  const errorLike = error as {
    description?: string;
    message?: string;
    error_code?: number;
    parameters?: { retry_after?: number };
  };

  const message = errorLike.description ?? errorLike.message ?? "Unknown Telegram send error";
  const normalized = message.toLowerCase();

  if (normalized.includes("bot was blocked") || normalized.includes("forbidden")) {
    return { ok: false, reason: "blocked", error: message };
  }

  if (errorLike.error_code === 429 || errorLike.parameters?.retry_after) {
    const failure: TelegramSendFailure = {
      ok: false,
      reason: "rate_limited",
      error: message,
    };
    if (errorLike.parameters?.retry_after !== undefined) {
      failure.retryAfterSeconds = errorLike.parameters.retry_after;
    }
    return failure;
  }

  if (normalized.includes("network") || normalized.includes("timeout") || normalized.includes("econn")) {
    return { ok: false, reason: "network", error: message };
  }

  return { ok: false, reason: "unknown", error: message };
}
