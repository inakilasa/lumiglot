// Italian lemmatizer: a table of forms built from Morph-it! (data/it/lemmas.txt), with the reading
// most heard in films first, and rules for what a table cannot list: joined pronouns and cut verbs.
import { splitJoined } from "./clitics";
import { type ExpressionIt, parseExpressionsIt } from "./mwe-list";
import { normalizeIt } from "./normalize";

export interface LemmaTableIt {
  /** Form → dictionary form. */
  first: ReadonlyMap<string, string>;
  /** Form → its other usual reading: "porta" is a door, and also "portare". */
  second: ReadonlyMap<string, string>;
  /** Lemmas a Spanish speaker reads without help: "famiglia", "importante". */
  transparent: ReadonlySet<string>;
  lemmas: ReadonlySet<string>;
  expressions: readonly ExpressionIt[];
}

const MAX_FORMS = 200_000;
const MAX_EXPRESSIONS = 10_000;
const MAX_WORD_LENGTH = 64;

/**
 * One lemma per line, then its forms. "+" starts second readings; "=", a list of transparent lemmas;
 * "*", the expressions of a level.
 */
export function parseLemmaTableIt(text: string): LemmaTableIt {
  const first = new Map<string, string>();
  const second = new Map<string, string>();
  const transparent = new Set<string>();
  const expressions: ExpressionIt[] = [];
  for (const line of text.split("\n")) {
    if (line.startsWith("* ")) {
      expressions.push(
        ...parseExpressionsIt(line.slice(2)).slice(0, MAX_EXPRESSIONS - expressions.length),
      );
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

const INFINITIVE = /(?:are|ere|ire|rre)$/;
export const isInfinitive = (word: string) => INFINITIVE.test(word);

/** "andar" → "andare", when that is a verb we know. */
function uncut(word: string, table: LemmaTableIt): string | undefined {
  if (!/[aei]r$/.test(word)) return undefined;
  const whole = `${word}e`;
  return table.lemmas.has(whole) ? whole : undefined;
}

/** The verb a form with joined pronouns belongs to, with them in plain form. */
export function readJoined(
  word: string,
  table: LemmaTableIt,
): { verb: string; host: string; clitics: readonly string[] } | undefined {
  for (const { hosts, clitics, verb: known } of splitJoined(word)) {
    if (known !== undefined) return { verb: known, host: hosts[0] ?? known, clitics };
    for (const host of hosts) {
      const verb = [table.first.get(host), table.second.get(host), host].find(
        (lemma) => lemma !== undefined && isInfinitive(lemma) && table.lemmas.has(lemma),
      );
      if (verb !== undefined) return { verb, host, clitics };
    }
  }
  return undefined;
}

/**
 * "uomini" → "uomo", "andavano" → "andare", "portamelo" → "portare". Words of the frequency list
 * (`isListed`) the table does not change are dictionary forms; unknown ones stay as they are.
 */
export function lemmatizeIt(
  word: string,
  table: LemmaTableIt,
  isListed: (word: string) => boolean,
): string {
  const normal = normalizeIt(word);
  const known = table.first.get(normal);
  if (known !== undefined) return known;
  if (table.lemmas.has(normal) || isListed(normal)) return normal;
  return uncut(normal, table) ?? readJoined(normal, table)?.verb ?? normal;
}
