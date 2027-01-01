// The table of forms of a language whose lemmas no short rule gives (data/<language>/lemmas.txt), and
// the expressions it carries. They are data, not code: written in data/<pair>/expressions.txt.

const LEVELS = ["A1", "A2", "B1", "B2"] as const;
const KINDS = ["structure", "idiom", "phrasal-verb"] as const;

export interface ListedExpression {
  /** As written in the list, with its gap ("tomar … en serio"). */
  pattern: string;
  /** Dictionary form ("tomar en serio"). */
  canonical: string;
  level: (typeof LEVELS)[number];
  kind: (typeof KINDS)[number];
}

export interface FormTable {
  /** Form → dictionary form. */
  first: ReadonlyMap<string, string>;
  /** Form → its other usual reading: "vino" is a drink, and also "venir". */
  second: ReadonlyMap<string, string>;
  /** Lemmas the learner reads without help, because their own language has them. */
  transparent: ReadonlySet<string>;
  lemmas: ReadonlySet<string>;
  expressions: readonly ListedExpression[];
}

const MAX_FORMS = 200_000;
const MAX_EXPRESSIONS = 10_000;
const MAX_WORD_LENGTH = 64;
const MAX_PATTERN_LENGTH = 80;

/** "no … nunca" is how grammars name it; elsewhere the gap is only ours. "seguir ~ndo" wants a gerund. */
export const canonicalOf = (pattern: string) =>
  (/^non? …/.test(pattern) ? pattern : pattern.replace(" … ", " "))
    .replace(/ ~ndo$/, " + gerundio")
    .replace(/ ~$/, "");

/** "B1 idiom|meter la pata|…": none if the level or the kind is unknown. */
export function parseListedExpressions(line: string): ListedExpression[] {
  const [heading = "", ...patterns] = line.split("|").map((part) => part.trim());
  const level = LEVELS.find((l) => heading.startsWith(`${l} `));
  const kind = KINDS.find((k) => heading.endsWith(` ${k}`));
  if (level === undefined || kind === undefined) return [];
  return patterns
    .filter((pattern) => pattern !== "" && pattern.length <= MAX_PATTERN_LENGTH)
    .map((pattern) => ({ pattern, canonical: canonicalOf(pattern), level, kind }));
}

/**
 * One lemma per line, then its forms. "+" starts second readings; "=", a list of transparent lemmas;
 * "*", the expressions of a level.
 */
export function parseFormTable(text: string): FormTable {
  const first = new Map<string, string>();
  const second = new Map<string, string>();
  const transparent = new Set<string>();
  const expressions: ListedExpression[] = [];
  for (const line of text.split("\n")) {
    if (line.startsWith("* ")) {
      const room = MAX_EXPRESSIONS - expressions.length;
      expressions.push(...parseListedExpressions(line.slice(2)).slice(0, room));
      continue;
    }
    const words = line
      .trim()
      .split(" ")
      .filter((word) => word.length <= MAX_WORD_LENGTH);
    const mark = words[0] === "+" || words[0] === "=" ? words.shift() : undefined;
    if (mark === "=") {
      for (const word of words) if (transparent.size < MAX_FORMS) transparent.add(word);
      continue;
    }
    const [lemma, ...forms] = words;
    const table = mark === "+" ? second : first;
    if (!lemma) continue;
    for (const form of forms)
      if (!table.has(form) && table.size < MAX_FORMS) table.set(form, lemma);
  }
  return { first, second, transparent, lemmas: new Set(first.values()), expressions };
}
