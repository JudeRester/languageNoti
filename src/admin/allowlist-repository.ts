export type AllowedTelegramUserRecord = {
  telegramUserId: string;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type AllowlistRepository = {
  listAllowedUsers(): Promise<AllowedTelegramUserRecord[]>;
  addAllowedUser(telegramUserId: string, note?: string): Promise<AllowedTelegramUserRecord>;
  removeAllowedUser(telegramUserId: string): Promise<boolean>;
  listAllowedTelegramUserIds(): Promise<string[]>;
};
