import type { CarryoverItem } from "./types.js";
import type { LocalDate } from "../time/local-date.js";

export class InMemoryCarryoverRepository {
  private itemsByUserAndDate = new Map<string, CarryoverItem[]>();

  setCarryover(userId: string, learningDate: LocalDate, items: CarryoverItem[]): void {
    this.itemsByUserAndDate.set(key(userId, learningDate), items);
  }

  getCarryover(userId: string, learningDate: LocalDate): CarryoverItem[] {
    return this.itemsByUserAndDate.get(key(userId, learningDate)) ?? [];
  }
}

function key(userId: string, learningDate: LocalDate): string {
  return `${userId}:${learningDate}`;
}
