// The French word lists: words by frequency (FrequencyWords) and form → lemma (Lexique 3.83).
const TOP = 25_000;
const WORD = /^\p{Ll}+(?:['-]\p{Ll}+)*'?$/u;
/** Pieces the source list cut off at an apostrophe; whole forms are listed next to them. */
const FRAGMENTS = new Set("t d l j m n s c qu hui aujourd est-ce quelqu'".split(" "));
const ALIASES = new Map([["quelqu'", "quelqu'un"]]);

/** Readings the film counts get wrong for a learner, or function words Lexique keeps apart. */
const FIXED = `ce cet cette ces|mon ma mes|ton ta tes|son sa ses|notre nos|votre vos
quel quelle quels quelles|celui celle ceux celles|lequel laquelle lesquels lesquelles
aucun aucune aucuns aucunes|autre autres|quelque quelques|certain certaine certains certaines
tel telle tels telles|chacun chacune|nul nulle nuls nulles|mien mienne miens miennes
tien tienne tiennes|sien sienne siens siennes|nôtre nôtres|vôtre vôtres
beau bel belle beaux belles|nouveau nouvel|vieux vieil vieille vieilles
parfait parfaite parfaits parfaites|désolé désolée désolés désolées|joli jolie jolis jolies
doué douée doués douées|navré navrée navrés navrées|fichu fichue fichus fichues
enchanté enchantée enchantés enchantées|taré tarée tarés tarées|bijou bijoux|au|aux
âgé âgée âgés âgées|pressé pressée pressés pressées|gérer gère gères|patate patates
fou folle folles fol|délire délires|galère galères|ragot ragots`
  .split(/[|\n]/)
  .map((line) => line.trim().split(" "));

/**
 * Most frequent words first, each one a single word for our own tokenizer. Only words `isFrench`
 * knows: the rest are names and English ("caitlin", "baby"), nothing to teach or to ask about.
 */
export function frequencyWords(text, normalize, tokenize, isFrench) {
  const words = new Set();
  for (const line of text.split("\n")) {
    const raw = normalize(line.split(" ")[0]?.trim() ?? "");
    const word = ALIASES.get(raw) ?? raw;
    if (!WORD.test(word) || FRAGMENTS.has(word) || !isFrench(word)) continue;
    const tokens = tokenize(word);
    if (tokens.length !== 1 || tokens[0].normal !== word) continue;
    words.add(word);
    if (words.size === TOP) break;
  }
  return [...words];
}

const decimal = (text) => Number(text.replace(",", "."));

export function readLexique(text, normalize) {
  const [, ...lines] = text.split("\n");
  return lines.flatMap((line) => {
    const c = line.split("\t");
    if (c.length < 14) return [];
    return [
      { form: normalize(c[0]), lemma: normalize(c[2]), films: decimal(c[8]), books: decimal(c[9]) },
    ];
  });
}

/** Best lemma per form: the reading most heard in films, then books; a lemma with a meaning wins ties. */
export function lemmaTable(rows, listed, explained) {
  const scores = new Map();
  for (const { form, lemma, films, books } of rows) {
    if (!WORD.test(form) || !WORD.test(lemma)) continue;
    const byLemma = scores.get(form) ?? new Map();
    byLemma.set(lemma, (byLemma.get(lemma) ?? 0) + films + books / 1_000 + 1e-6);
    scores.set(form, byLemma);
  }
  const lemmaOf = new Map();
  for (const [form, byLemma] of scores) {
    const ranked = [...byLemma].sort(
      (a, b) => b[1] - a[1] || Number(explained.has(b[0])) - Number(explained.has(a[0])),
    );
    const lemma = ranked[0][0];
    if (lemma !== form && (listed.has(form) || explained.has(lemma))) lemmaOf.set(form, lemma);
  }
  for (const [lemma, ...forms] of FIXED) {
    lemmaOf.delete(lemma);
    for (const form of forms) lemmaOf.set(form, lemma);
  }
  // "vacances" and "toilettes" are words of their own: a plural the dictionary explains stays.
  for (const [form, lemma] of lemmaOf)
    if (explained.has(form) && form === `${lemma}s`) lemmaOf.delete(form);
  const groups = new Map();
  for (const [form, lemma] of lemmaOf) groups.set(lemma, [...(groups.get(lemma) ?? []), form]);
  const text = [...groups]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([lemma, forms]) => [lemma, ...forms.sort()].join(" "))
    .join("\n");
  return { lemmaOf, text: `${text}\n` };
}
