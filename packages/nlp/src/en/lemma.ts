// Rule-based English lemmatizer: irregular forms, then suffix rules whose guesses must be real
// words (checked against a dictionary such as the frequency list). No POS tagging, so it picks
// the most useful reading for a learner, not always the grammatically right one. Slang
// ("gonna", "wanna") is kept as is: priority categories handle it (roadmap M4-T3).
import { COMPARABLE, IRREGULAR, KEEP } from "./irregular";
import { normalizeEn } from "./normalize";

/** Whether a lowercase word exists (e.g. is in the frequency list). */
export type IsKnownWord = (word: string) => boolean;

const NEGATION = /^(.+)n't$/;
const CLITIC = /^(.+)'(?:s|ll|d|re|ve|m)$/;
const PLURAL_POSSESSIVE = /^(.+s)'$/;
const VOWEL = /[aeiouy]/;
const MIN_LEMMA_LENGTH = 3;
/** Longer "words" (garbage, crafted lines) are returned normalised, not lemmatised. */
const MAX_WORD_LENGTH = 64;
/** Final doubles that belong to the base ("call", "kiss"), not to the inflection ("stopped"). */
const BASE_DOUBLES = new Set(["ll", "ss", "ff", "zz"]);

function isDoubled(stem: string): boolean {
  const a = stem.at(-1);
  return a !== undefined && a === stem.at(-2) && !VOWEL.test(a);
}

/** One vowel then one final consonant: "hop", "com", "mak" (base usually ends in "e"). */
function isShortSyllable(stem: string): boolean {
  return /^[^aeiouy]*[aeiou][^aeiouwxy]$/.test(stem.replace(/^qu/, "q"));
}

/** Bases a stem left by "-ed"/"-ing" may come from, most likely first. */
function verbBases(stem: string): string[] {
  if (!VOWEL.test(stem)) return [];
  if (isDoubled(stem)) {
    const single = stem.slice(0, -1);
    return BASE_DOUBLES.has(stem.slice(-2)) ? [stem, single] : [single, stem];
  }
  if (isShortSyllable(stem)) return [`${stem}e`, stem];
  return [stem, `${stem}e`];
}

function pluralCandidates(w: string): string[] {
  if (w.endsWith("men")) return [`${w.slice(0, -3)}man`];
  if (w.endsWith("ies")) return w.length > 4 ? [`${w.slice(0, -3)}y`, w.slice(0, -1)] : [];
  if (w.endsWith("ves")) return [w.slice(0, -1), `${w.slice(0, -3)}f`, `${w.slice(0, -3)}fe`];
  if (/(?:ch|sh|x|z|ss)es$/.test(w)) return [w.slice(0, -2), w.slice(0, -1)];
  if (w.endsWith("es")) return [w.slice(0, -1), w.slice(0, -2)];
  if (w.endsWith("s") && !/(?:ss|us|is)$/.test(w)) return [w.slice(0, -1)];
  return [];
}

function pastCandidates(w: string): string[] {
  if (w.endsWith("ied")) return w.length > 4 ? [`${w.slice(0, -3)}y`] : [];
  if (w.endsWith("eed")) return w.length > 4 ? [w.slice(0, -1)] : [];
  if (w.endsWith("ed")) return verbBases(w.slice(0, -2));
  if (w.endsWith("ing")) return verbBases(w.slice(0, -3));
  return [];
}

function comparativeCandidates(w: string): string[] {
  const stem = /^(.+?)(?:er|est)$/.exec(w)?.[1];
  if (stem === undefined) return [];
  const bases = stem.endsWith("i") ? [`${stem.slice(0, -1)}y`] : verbBases(stem);
  return bases.filter((base) => COMPARABLE.has(base));
}

function isPlausible(candidate: string, isKnown: IsKnownWord): boolean {
  return candidate.length >= MIN_LEMMA_LENGTH && VOWEL.test(candidate) && isKnown(candidate);
}

/** Irregular form, kept word, or the first suffix-rule guess the dictionary knows. */
function lemmatizeBare(word: string, isKnown: IsKnownWord): string {
  const irregular = IRREGULAR.get(word);
  if (irregular !== undefined) return irregular;
  if (KEEP.has(word)) return word;
  const comparative = comparativeCandidates(word)[0];
  if (comparative !== undefined) return comparative;
  const candidates = [...pastCandidates(word), ...pluralCandidates(word)];
  return candidates.find((c) => isPlausible(c, isKnown)) ?? word;
}

/** One clitic layer at most. The part before "'s"/"n't" is taken as written ("James's"). */
function lemmatizeNormal(word: string, isKnown: IsKnownWord): string {
  const irregular = IRREGULAR.get(word);
  if (irregular !== undefined) return irregular;
  const host = NEGATION.exec(word)?.[1] ?? CLITIC.exec(word)?.[1];
  if (host !== undefined) return IRREGULAR.get(host) ?? host;
  const plural = PLURAL_POSSESSIVE.exec(word)?.[1];
  return lemmatizeBare(plural ?? word, isKnown);
}

/**
 * Dictionary form of an English word as written in a subtitle: "Running" → "run", "mice" →
 * "mouse", "doesn't" → "do", "rabbit's" → "rabbit". Unknown words come back normalised.
 */
export function lemmatizeEn(word: string, isKnown: IsKnownWord): string {
  const normal = normalizeEn(word);
  return normal.length > MAX_WORD_LENGTH ? normal : lemmatizeNormal(normal, isKnown);
}
