// The Spanish word lists: words by frequency (FrequencyWords) and form → lemma (Wiktionary).
import { FIXED, NOT_LEMMAS, NOT_SPANISH, SECOND, VERB_FIRST } from "./spanish-fixed.mjs";

const TOP = 25_000;
const WORD = /^\p{Ll}+(?:-\p{Ll}+)*$/u;
/** A second reading is kept when at least this share of a form's uses is its own. */
const SECOND_SHARE = 0.12;
const ACCENTS = { a: "á", e: "é", i: "í", o: "ó", u: "ú", n: "ñ" };
const isVerb = (word) => /(?:[aei]r|ír)$/.test(word);

/** Counts with the words typed without their accent ("corazon") added to the right ones. */
export function joinUnaccented(counts, isKnown) {
  const joined = new Map(counts);
  const aliases = new Map();
  for (const [word, count] of counts) {
    if (isKnown(word) || /[áéíóúñ]/.test(word)) continue;
    const options = [...word].flatMap((letter, i) => {
      const right = ACCENTS[letter] && `${word.slice(0, i)}${ACCENTS[letter]}${word.slice(i + 1)}`;
      return right && isKnown(right) && (counts.get(right) ?? 0) > count ? [right] : [];
    });
    if (options.length !== 1) continue;
    aliases.set(word, options[0]);
    joined.set(options[0], joined.get(options[0]) + count);
    joined.delete(word);
  }
  return { counts: joined, aliases };
}

/** Only readings that are words of their own, and verbs somebody says. */
export function usefulReadings(readings, { explained, counts }) {
  const out = new Map();
  for (const [form, byLemma] of readings) {
    const kept = [...byLemma].filter(
      ([lemma]) =>
        explained.has(lemma) &&
        !NOT_LEMMAS.has(lemma) &&
        (!isVerb(lemma) || lemma === form || counts.has(lemma)),
    );
    if (kept.length > 0) out.set(form, new Map(kept));
  }
  return out;
}

/** Most frequent words first, each one a single word for our own tokenizer, without names. */
export function frequencyWords(counts, tokenize, isSpanish) {
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .map(([word]) => word)
    .filter((word) => {
      if (!WORD.test(word) || NOT_SPANISH.has(word) || !isSpanish(word)) return false;
      const tokens = tokenize(word);
      return tokens.length === 1 && tokens[0].normal === word;
    })
    .slice(0, TOP);
}

/** "casita", "buenísimo", "rápidamente": sizes and adverbs Spanish makes at will. */
function unsized(word, explained) {
  const plain = word.replace(/ísim/, "isim");
  const stem = /^(.{2,}?)(?:c?it|ecit|ill|isim|az|ot|on|ón)[oa]s?$/.exec(plain)?.[1];
  const ends = word.replace(/s$/, "").at(-1) === "a" ? ["a", "o", "e", ""] : ["o", "a", "e", ""];
  const stems =
    stem === undefined ? [] : [stem, stem.replace(/qu$/, "c"), stem.replace(/gu$/, "g")];
  return stems.flatMap((s) => ends.map((e) => s + e)).find((w) => w.length > 3 && explained.has(w));
}

const masculine = (form) => form.replace(/as$/, "o").replace(/os$/, "o").replace(/a$/, "o");

/** First and second lemma of every form worth listing. */
export function chooseLemmas({
  ranked,
  listed,
  explained,
  adjectives,
  counts,
  readJoined,
  aliases,
}) {
  const first = new Map();
  const second = new Map();
  const choose = (form) => {
    const options = ranked.get(form);
    const verb = VERB_FIRST.has(form) && options.find(([lemma]) => isVerb(lemma));
    return verb || options[0];
  };
  for (const [form, options] of ranked) {
    let best = choose(form);
    // "cansadas" is read as "cansado" is: the adjective, or the verb it comes from.
    const base = masculine(form);
    // "música", "carrera": a word of its own, heard more than the adjective.
    const single = form.replace(/s$/, "");
    const isOwn =
      options.some(([lemma]) => lemma === single) &&
      (counts.get(single) ?? 0) > (counts.get(base) ?? 0);
    const isAdjective =
      base !== form && !isOwn && adjectives.has(base) && options.some(([lemma]) => lemma === base);
    if (isAdjective && ranked.has(base)) {
      const [lemma] = choose(base);
      best = options.find((o) => o[0] === lemma) ?? options.find((o) => o[0] === base);
    }
    const other = options.find((o) => o !== best && o[1] >= SECOND_SHARE);
    if (!listed.has(form) && best[1] < 0.5) continue;
    if (best[0] !== form) first.set(form, best[0]);
    if (other) second.set(form, other[0]);
  }
  for (const word of listed) {
    // "arreglárselas" has an entry of its own, but it is "arreglar" with its pronouns.
    const isOwn = explained.has(word) && !/[aeiáéí]r\p{L}+$/u.test(word);
    if (ranked.has(word) || isOwn) continue;
    const lemma = readJoined(word) ?? unsized(word, explained);
    if (lemma !== undefined && lemma !== word) first.set(word, lemma);
  }
  for (const [word, right] of aliases) first.set(word, first.get(right) ?? right);
  applyFixed(first, second);
  return { first, second };
}

/** What is written by hand wins over the counts. */
function applyFixed(first, second) {
  for (const [lemma, ...forms] of FIXED)
    for (const form of [lemma, ...forms]) {
      first.delete(form);
      if (form !== lemma) first.set(form, lemma);
      if (second.get(form) === lemma || !second.has(form)) second.delete(form);
    }
  for (const [form, lemma] of SECOND) second.set(form, lemma);
  for (const [form, lemma] of second) if ((first.get(form) ?? form) === lemma) second.delete(form);
}
