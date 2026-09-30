export type ParseAddResult =
  | {
      ok: true;
      term: string;
      meaning: string;
      /** Optional grammatical article the user prefixed (e.g. der/die/das). */
      article?: string;
      /** Optional example sentence provided after a "|" separator. */
      example?: string;
    }
  | {
      ok: false;
    };

/**
 * Known leading articles that may prefix a term. Stored verbatim (no gender
 * inference): the article itself is the display-worthy signal, and languages
 * without articles simply never match here.
 */
const LEADING_ARTICLES = new Set(["der", "die", "das", "le", "la", "les", "el", "los", "las"]);

/**
 * Parse `/add`. Backward compatible with `/add term - meaning`. Additionally:
 *   /add der Apfel - 사과              -> term "Apfel", article "der"
 *   /add Apfel - 사과 | Der Apfel ...  -> example after "|"
 *   /add der Apfel - 사과 | Der ...    -> both
 * The article is only split off when the first whitespace-delimited token is a
 * known article AND at least one more token remains for the term.
 */
export function parseAddCommand(input: string): ParseAddResult {
  const text = input.replace(/^\/add(@\w+)?/i, "").trim();
  const separator = text.includes(" - ") ? " - " : text.includes("-") ? "-" : null;

  if (!separator) {
    return { ok: false };
  }

  const [rawTerm, ...meaningParts] = text.split(separator);
  let term = rawTerm?.trim() ?? "";
  let meaningAndExample = meaningParts.join(separator).trim();

  if (!term || !meaningAndExample) {
    return { ok: false };
  }

  // Optional example after a "|".
  let example: string | undefined;
  const pipeIndex = meaningAndExample.indexOf("|");
  if (pipeIndex >= 0) {
    example = meaningAndExample.slice(pipeIndex + 1).trim() || undefined;
    meaningAndExample = meaningAndExample.slice(0, pipeIndex).trim();
  }
  const meaning = meaningAndExample;
  if (!meaning) {
    return { ok: false };
  }

  // Optional leading article: only split when a term remains afterwards.
  let article: string | undefined;
  const spaceIndex = term.indexOf(" ");
  if (spaceIndex > 0) {
    const firstToken = term.slice(0, spaceIndex);
    const rest = term.slice(spaceIndex + 1).trim();
    if (rest.length > 0 && LEADING_ARTICLES.has(firstToken.toLowerCase())) {
      article = firstToken;
      term = rest;
    }
  }

  return {
    ok: true,
    term,
    meaning,
    ...(article ? { article } : {}),
    ...(example ? { example } : {}),
  };
}
