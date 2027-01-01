// French lemmatizer: a table of forms from Lexique 3.83 (data/fr/lemmas.txt), built for the most
// heard reading of each form in films. A word the table does not know stays as it is.
import { normalizeFr } from "./normalize";

/** Form → dictionary form. */
export type LemmaTable = ReadonlyMap<string, string>;

const MAX_FORMS = 200_000;
const MAX_WORD_LENGTH = 64;

const ELIDED: LemmaTable = new Map([
  ["c'", "ce"],
  ["d'", "de"],
  ["j'", "je"],
  ["l'", "le"],
  ["m'", "me"],
  ["n'", "ne"],
  ["s'", "se"],
  ["t'", "te"],
  ["qu'", "que"],
  ["jusqu'", "jusque"],
  ["lorsqu'", "lorsque"],
  ["puisqu'", "puisque"],
  ["quoiqu'", "quoique"],
]);

/** One lemma per line, then its forms, split by spaces. Overlong and repeated forms are skipped. */
export function parseLemmaTable(text: string): LemmaTable {
  const table = new Map<string, string>();
  for (const line of text.split("\n")) {
    const [lemma, ...forms] = line.trim().split(" ");
    if (!lemma || lemma.length > MAX_WORD_LENGTH) continue;
    for (const form of forms) {
      if (form.length > MAX_WORD_LENGTH || table.has(form)) continue;
      if (table.size === MAX_FORMS) return table;
      table.set(form, lemma);
    }
  }
  return table;
}

/** "chevaux" → "cheval", "allait" → "aller", "l'" → "le". */
export function lemmatizeFr(word: string, table: LemmaTable): string {
  const normal = normalizeFr(word);
  return ELIDED.get(normal) ?? table.get(normal) ?? normal;
}

const ER_ENDINGS = new Set(
  `e es ent ons ez é ée és ées er ais ait ions iez aient ant a as âmes èrent
   erai eras era erons erez eront erais erait erions eriez eraient`.split(/\s+/),
);

/** "couche" can be the noun or "coucher": whether a form reads as a regular "-er" verb. */
export function isFormOfErVerb(form: string, infinitive: string): boolean {
  if (!infinitive.endsWith("er")) return false;
  const stem = infinitive.slice(0, -2);
  return stem.length >= 3 && form.startsWith(stem) && ER_ENDINGS.has(form.slice(stem.length));
}
