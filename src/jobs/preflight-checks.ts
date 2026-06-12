export type TelegramTokenCheck = {
  valid: boolean;
  warnings: string[];
};

export type PreflightOkInput = {
  telegramTokenValid: boolean;
  missingTables: string[];
  missingEnums: string[];
  failedModelChecks: string[];
  migrationTableExists: boolean;
  appliedMigrationCount: number;
  unresolvedMigrationCount: number;
};

export function checkTelegramToken(token: string): TelegramTokenCheck {
  const warnings: string[] = [];
  const trimmed = token.trim();
  if (trimmed === "replace-me") {
    warnings.push("TELEGRAM_BOT_TOKEN is still the .env.example placeholder.");
  }
  if (!/^\d+:[A-Za-z0-9_-]{20,}$/.test(trimmed)) {
    warnings.push("TELEGRAM_BOT_TOKEN does not look like a Telegram bot token.");
  }
  return { valid: warnings.length === 0, warnings };
}

export function evaluatePreflightOk(input: PreflightOkInput): boolean {
  return (
    input.telegramTokenValid &&
    input.missingTables.length === 0 &&
    input.missingEnums.length === 0 &&
    input.failedModelChecks.length === 0 &&
    input.migrationTableExists &&
    input.appliedMigrationCount > 0 &&
    input.unresolvedMigrationCount === 0
  );
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
