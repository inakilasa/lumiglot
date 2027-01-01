// The Italian expressions, by the level and kind they are taught at. They are data, not code: written
// in data/it-es/expressions.txt, which says how, and carried by the table of forms.

const LEVELS = ["A1", "A2", "B1", "B2"] as const;
const KINDS = ["structure", "idiom", "phrasal-verb"] as const;

export interface ExpressionIt {
  /** As written in the list, with its gap ("prendere … sul serio"). */
  pattern: string;
  /** Dictionary form ("prendere sul serio"). */
  canonical: string;
  level: (typeof LEVELS)[number];
  kind: (typeof KINDS)[number];
}

/** "non … mai" is how grammars name it; elsewhere the gap is only ours. */
export const canonicalOf = (pattern: string) =>
  (pattern.startsWith("non …") ? pattern : pattern.replace(" … ", " ")).replace(/ ~$/, "");

const MAX_LENGTH = 80;

/** "B1 idiom|in bocca al lupo|…": none if the level or the kind is unknown. */
export function parseExpressionsIt(line: string): ExpressionIt[] {
  const [heading = "", ...patterns] = line.split("|").map((part) => part.trim());
  const level = LEVELS.find((l) => heading.startsWith(`${l} `));
  const kind = KINDS.find((k) => heading.endsWith(` ${k}`));
  if (level === undefined || kind === undefined) return [];
  return patterns
    .filter((pattern) => pattern !== "" && pattern.length <= MAX_LENGTH)
    .map((pattern) => ({ pattern, canonical: canonicalOf(pattern), level, kind }));
}
