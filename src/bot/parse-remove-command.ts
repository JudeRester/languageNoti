export type ParseRemoveResult =
  | {
      ok: true;
      term: string;
    }
  | {
      ok: false;
    };

export function parseRemoveCommand(input: string): ParseRemoveResult {
  const term = input.replace(/^\/(remove|archive)(@\w+)?/i, "").trim();
  if (!term) {
    return { ok: false };
  }

  return { ok: true, term };
}
