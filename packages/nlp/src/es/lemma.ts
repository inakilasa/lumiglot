// Spanish lemmatizer: a table of forms built from Wiktionary (data/es/lemmas.txt), with the reading
// most heard in films first, and a rule for what a table cannot list: joined pronouns.
import type { FormTable } from "../form-table";
import { splitJoined } from "./clitics";
import { normalizeEs } from "./normalize";

export const isInfinitive = (word: string) => /(?:[aei]r|ír)$/.test(word);

/** The verb a form with joined pronouns belongs to, and those pronouns. */
export function readJoined(
  word: string,
  table: Pick<FormTable, "first" | "second" | "lemmas">,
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
 * "fuimos" → "ir", "manos" → "mano", "dímelo" → "decir". Words of the frequency list (`isListed`)
 * the table does not change are dictionary forms; unknown ones stay as they are.
 */
export function lemmatizeEs(
  word: string,
  table: FormTable,
  isListed: (word: string) => boolean,
): string {
  const normal = normalizeEs(word);
  const known = table.first.get(normal);
  if (known !== undefined) return known;
  if (table.lemmas.has(normal) || isListed(normal)) return normal;
  return readJoined(normal, table)?.verb ?? normal;
}
