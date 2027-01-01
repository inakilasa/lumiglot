// The Italian word lists: words by frequency (FrequencyWords) and form → lemma (Morph-it!).
import {
  AUXILIARIES,
  FIXED,
  MORE_NOUNS,
  NOT_ITALIAN,
  NOUNS_FIRST,
  RARE_PARTICIPLES,
  SECOND,
} from "./italian-fixed.mjs";

const TOP = 25_000;
const WORD = /^'?\p{Ll}+(?:-\p{Ll}+)*'?$/u;
const ROUNDS = 40;
/** A second reading is kept when at least this share of a form's uses is its own. */
const SECOND_SHARE = 0.12;

// How often each form of a word is used, roughly; only their proportions matter. They split a form
// two words share ("porta") by how much each one is heard in the forms it shares with nobody.
const NOUN = { singular: 0.72, plural: 0.28 };
const ADJECTIVE = { o: 0.4, a: 0.3, i: 0.17, e: 0.13 };
const TENSES = {
  "inf.pres": { all: 0.2 },
  "ger.pres": { all: 0.03 },
  "part.pres": { all: 0.001 },
  "part.past": { S: 0.16, SF: 0.05, P: 0.03, PF: 0.015 },
  "ind.pres": { S1: 0.09, S2: 0.08, S3: 0.12, P1: 0.03, P2: 0.015, P3: 0.035 },
  "ind.impf": { S1: 0.01, S2: 0.006, S3: 0.02, P1: 0.003, P2: 0.002, P3: 0.008 },
  "ind.past": { S1: 0.002, S2: 0.0005, S3: 0.007, P1: 0.0003, P2: 0.0002, P3: 0.002 },
  "ind.fut": { S1: 0.008, S2: 0.006, S3: 0.008, P1: 0.004, P2: 0.002, P3: 0.003 },
  "cond.pres": { S1: 0.005, S2: 0.004, S3: 0.006, P1: 0.002, P2: 0.001, P3: 0.002 },
  "sub.pres": { S1: 0.003, S2: 0.003, S3: 0.008, P1: 0.001, P2: 0.001, P3: 0.003 },
  "sub.impf": { S1: 0.002, S2: 0.002, S3: 0.002, P1: 0.0005, P2: 0.0005, P3: 0.001 },
  "impr.pres": { S2: 0.05, P1: 0.01, P2: 0.015 },
};

/** Readings of every form: `Map<form, Map<lemma, share>>`. */
export function readMorphIt({ verbs, nouns, adjectives }, normalize) {
  const readings = new Map();
  const add = (form, baseForm, share) => {
    const key = normalize(form);
    const lemma = normalize(baseForm);
    if (!WORD.test(key) || !WORD.test(lemma)) return;
    const byLemma = readings.get(key) ?? new Map();
    byLemma.set(lemma, (byLemma.get(lemma) ?? 0) + share);
    readings.set(key, byLemma);
  };
  for (const [lemma, conjugation] of [...Object.entries(verbs), ...Object.entries(AUXILIARIES)]) {
    add(lemma, lemma, TENSES["inf.pres"].all);
    for (const [name, shares] of Object.entries(TENSES)) {
      const [mood, tense] = name.split(".");
      const forms = conjugation[mood]?.[tense];
      if (!forms || name === "inf.pres") continue;
      if (typeof forms === "string") {
        // Some gerunds come with a pronoun ("potendosi").
        const gerund = /^.*[ae]ndo/.exec(forms)?.[0];
        if (gerund) add(gerund, lemma, shares.all);
      } else
        for (const [who, form] of Object.entries(forms))
          add(form, lemma, shares[who] ?? shares.all);
    }
  }
  for (const [form, lemma] of [...Object.entries(nouns), ...MORE_NOUNS])
    if (!adjectives[form]?.[1] || form !== lemma)
      add(form, lemma, form === lemma ? NOUN.singular : NOUN.plural);
  for (const [form, [lemma, isParticiple]] of Object.entries(adjectives))
    if (!isParticiple) add(form, lemma, ADJECTIVE[form.at(-1)] ?? 0.1);
  return readings;
}

/** How much each lemma is used: expectation-maximisation over the counts of the forms. */
function weighLemmas(readings, countOf) {
  const weight = new Map();
  const shares = new Map();
  for (const byLemma of readings.values())
    for (const [lemma, share] of byLemma) {
      weight.set(lemma, 1);
      shares.set(lemma, (shares.get(lemma) ?? 0) + share);
    }
  for (let round = 0; round < ROUNDS; round++) {
    const next = new Map();
    for (const [form, byLemma] of readings) {
      const count = countOf.get(form) ?? 0;
      if (count === 0) continue;
      let total = 0;
      for (const [lemma, share] of byLemma) total += weight.get(lemma) * share;
      for (const [lemma, share] of byLemma)
        next.set(
          lemma,
          (next.get(lemma) ?? 0) + (total > 0 ? (count * weight.get(lemma) * share) / total : 0),
        );
    }
    for (const lemma of weight.keys())
      weight.set(lemma, (next.get(lemma) ?? 0) / shares.get(lemma));
  }
  return weight;
}

/** Form → lemmas, the most heard first, each with its part of the form's uses. */
export function rankReadings(readings, countOf) {
  const weight = weighLemmas(readings, countOf);
  const ranked = new Map();
  for (const [form, byLemma] of readings) {
    const scores = [...byLemma].map(([lemma, share]) => [lemma, weight.get(lemma) * share + 1e-9]);
    const total = scores.reduce((sum, [, score]) => sum + score, 0);
    ranked.set(
      form,
      scores.map(([lemma, score]) => [lemma, score / total]).sort((a, b) => b[1] - a[1]),
    );
  }
  return ranked;
}

/** Counts of the source list, with the spellings we join ("perche", "perché") added up. */
export function readCounts(text, normalize) {
  const counts = new Map();
  for (const line of text.split("\n")) {
    const [raw, count] = line.trim().split(" ");
    if (!raw || !count) continue;
    const word = normalize(raw);
    counts.set(word, (counts.get(word) ?? 0) + Number(count));
  }
  return counts;
}

/** Most frequent words first, each one a single word for our own tokenizer, without names. */
export function frequencyWords(counts, tokenize, isItalian) {
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .map(([word]) => word)
    .filter((word) => {
      if (!WORD.test(word) || NOT_ITALIAN.has(word) || !isItalian(word)) return false;
      const tokens = tokenize(word);
      return tokens.length === 1 && tokens[0].normal === word;
    })
    .slice(0, TOP);
}

/** "andar" → "andare", "signor" → "signore", "gran" → "grande". */
function uncut(word, ranked) {
  if (!/[lrn]$/.test(word)) return undefined;
  const whole = ["e", "o"].map((vowel) => `${word}${vowel}`).find((form) => ranked.has(form));
  return whole && ranked.get(whole)[0][0];
}

/** Sizes and tempers Italian makes at will: "gattino", "ragazzaccio", "bellissimo". */
function unsized(word, ranked, explained) {
  const stem = /^(.{3,})(?:issim|in|ett|ell|on|acci|ucci)[oaie]$/.exec(word)?.[1];
  if (stem === undefined) return undefined;
  const hard = stem.endsWith("h") ? stem.slice(0, -1) : stem;
  for (const end of ["o", "a", "e"]) {
    const lemma = ranked.get(`${hard}${end}`)?.[0]?.[0];
    if (lemma !== undefined && lemma === `${hard}${end}` && explained.has(lemma)) return lemma;
  }
  return undefined;
}

/** First and second lemma of every form worth listing. */
export function chooseLemmas({ ranked, listed, explained, isNoun, readJoined, participles }) {
  const first = new Map();
  const second = new Map();
  for (const [form, options] of ranked) {
    const hasMeaning = ([lemma, share]) => explained.has(lemma) && share > 0.2;
    // "arrestato" is the verb first, and then the adjective made from it.
    const verb = options.find(([l]) => participles.get(form) === l && explained.has(l));
    // "partita" is first the match, and then the verb "partire".
    const named = options.filter((o) => NOUNS_FIRST.has(o[0]));
    const noun = verb && (named.find((o) => o[0] === form) ?? named[0]);
    const best = noun ?? verb ?? options.find(hasMeaning) ?? options[0];
    const other = noun
      ? verb
      : options.find((o) => o !== best && o[1] >= SECOND_SHARE && explained.has(o[0]));
    if (!listed.has(form) && !explained.has(best[0])) continue;
    if (best[0] !== form) first.set(form, best[0]);
    if (other) second.set(form, other[0]);
  }
  for (const word of listed) {
    if (ranked.has(word) && !/rsi$/.test(word)) continue;
    const verb = /r(?:[mtscv][ie]|gli|l[oaie]|ne)/.test(word) ? readJoined(word) : undefined;
    if (explained.has(word) && verb === undefined) continue;
    const lemma =
      verb ?? uncut(word, ranked) ?? readJoined(word) ?? unsized(word, ranked, explained);
    if (lemma !== undefined && lemma !== word) first.set(word, lemma);
  }
  // A plural or a superlative with no entry of its own and a base that has one.
  for (const [form, lemma] of first) {
    if (explained.has(lemma)) continue;
    const base = unsized(lemma, ranked, explained);
    if (base !== undefined) first.set(form, base);
  }
  for (const word of listed) {
    if (first.has(word) || explained.has(word)) continue;
    const base = singular(word, explained);
    if (base !== undefined) first.set(word, base);
  }
  keepNouns({ first, second, listed, isNoun });
  for (const [lemma, ...forms] of FIXED) {
    for (const form of [lemma, ...forms]) {
      first.delete(form);
      second.delete(form);
    }
    for (const form of forms) first.set(form, lemma);
  }
  for (const [form, lemma] of SECOND) second.set(form, lemma);
  return { first, second };
}

const groupLines = (table, mark) => {
  const groups = new Map();
  for (const [form, lemma] of table) groups.set(lemma, [...(groups.get(lemma) ?? []), form]);
  return [...groups]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([lemma, forms]) => [...mark, lemma, ...forms.sort()].join(" "));
};

/** "il peccato": a form of a verb that is also a noun keeps both readings. */
function keepNouns({ first, second, listed, isNoun }) {
  for (const word of listed) {
    const verb = first.get(word);
    if (!verb || !/(?:are|ere|ire|rre)$/.test(verb) || !isNoun(word)) continue;
    if (NOUNS_FIRST.has(word)) {
      first.delete(word);
      second.set(word, verb);
    } else if (!second.has(word)) second.set(word, word);
  }
}

/** "pagine" → "pagina", "turisti" → "turista", when the source does not say so. */
function singular(word, explained) {
  const stem = word.replace(/h?[ei]$/, "");
  const endings = word.endsWith("e") ? ["a"] : word.endsWith("i") ? ["o", "e", "a", "io"] : [];
  return stem.length < 3 ? undefined : endings.map((e) => stem + e).find((w) => explained.has(w));
}

/** The text of `lemmas.txt`, as `parseLemmaTableIt` reads it. */
export function writeLemmas({ first, second }, transparent) {
  const sorted = [...transparent].sort();
  return `${[...groupLines(first, []), ...groupLines(second, ["+"]), ["=", ...sorted].join(" ")].join("\n")}\n`;
}

/** Participle → its verb. */
export function readParticiples(verbs, normalize) {
  const out = new Map();
  for (const [lemma, conjugation] of Object.entries(verbs))
    for (const form of Object.values(conjugation.part?.past ?? {}))
      if (!out.has(form) && !RARE_PARTICIPLES.has(lemma)) out.set(normalize(form), lemma);
  return out;
}
