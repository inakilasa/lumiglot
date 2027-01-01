// Italian lemmatizer: a table of forms built from Morph-it! (data/it/lemmas.txt), with the reading
// most heard in films first, and rules for what a table cannot list: joined pronouns and cut verbs.
import { type FormTable, parseFormTable } from "../form-table";
import { splitJoined } from "./clitics";
import { normalizeIt } from "./normalize";

export type LemmaTableIt = FormTable;
export const parseLemmaTableIt = parseFormTable;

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
