export type ParseAddResult =
  | {
      ok: true;
      term: string;
      meaning: string;
    }
  | {
      ok: false;
    };

export function parseAddCommand(input: string): ParseAddResult {
  const text = input.replace(/^\/add(@\w+)?/i, "").trim();
  const separator = text.includes(" - ") ? " - " : text.includes("-") ? "-" : null;

  if (!separator) {
    return { ok: false };
  }

  const [rawTerm, ...meaningParts] = text.split(separator);
  const term = rawTerm?.trim() ?? "";
  const meaning = meaningParts.join(separator).trim();

  if (!term || !meaning) {
    return { ok: false };
  }

  return { ok: true, term, meaning };
}
