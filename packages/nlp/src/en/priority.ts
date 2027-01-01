// Finds priority-category items in a tokenised English line (roadmap M4-T3).
import type { Mwe, PrioritySpan } from "../pack";
import type { Token } from "../token";
import { IRREGULAR_VERB_FORMS } from "./irregular";
import { FALSE_FRIENDS_ES, SLANG } from "./priority-list";

/** Auxiliaries and light verbs: irregular, but too basic to be worth flagging on their own. */
const BASIC_VERBS = new Set(["be", "have", "do", "go", "get", "say", "make"]);
/** Forms that are mostly another word in subtitles ("turn left", "I found it" is fine but "lit" is slang). */
const HOMOGRAPHS = new Set(["left", "lit", "saw", "found"]);
/** "-ed" words that are not participles. */
const NOT_PARTICIPLES = new Set([
  "indeed",
  "need",
  "speed",
  "feed",
  "seed",
  "bleed",
  "breed",
  "weed",
]);
const HAVE = new Set(["have", "has", "'ve", "i've", "you've", "we've", "they've", "who've"]);
const BE = new Set([
  "be",
  "am",
  "is",
  "are",
  "was",
  "were",
  "been",
  "being",
  "get",
  "got",
  "i'm",
  "you're",
  "he's",
  "she's",
  "it's",
  "we're",
  "they're",
]);
const HAD = new Set(["had"]);
const MODALS = new Set(["would", "could", "should", "might", "must", "wouldn't", "couldn't"]);
/** Words that may sit between an auxiliary and its participle ("have never seen"). */
const ADVERBS = new Set([
  "already",
  "just",
  "never",
  "ever",
  "not",
  "n't",
  "still",
  "yet",
  "always",
]);

function isParticiple(word: string): boolean {
  const lemma = IRREGULAR_VERB_FORMS.get(word);
  if (lemma !== undefined) return lemma !== "be" || word === "been";
  return word.length > 3 && word.endsWith("ed") && !NOT_PARTICIPLES.has(word);
}

function participleAfter(tokens: readonly Token[], from: number): number | undefined {
  for (let i = from; i < Math.min(tokens.length, from + 2); i++) {
    const t = tokens[i];
    if (t === undefined || (i > from && t.afterPunctuation)) return undefined;
    if (isParticiple(t.normal)) return i;
    if (!ADVERBS.has(t.normal)) return undefined;
  }
  return undefined;
}

function tensePatterns(tokens: readonly Token[]): PrioritySpan[] {
  const spans: PrioritySpan[] = [];
  const add = (start: number, end: number, note: string) =>
    spans.push({ start, end: end + 1, category: "tense-pattern", note });
  tokens.forEach((t, i) => {
    const next = tokens[i + 1];
    const w = t.normal;
    if (
      w === "used" &&
      next?.normal === "to" &&
      !next.afterPunctuation &&
      !BE.has(tokens[i - 1]?.normal ?? "")
    ) {
      add(i, i + 1, "used to");
      return;
    }
    if ((MODALS.has(w) || w === "'d") && next?.normal === "have") {
      const p = participleAfter(tokens, i + 2);
      if (p !== undefined)
        add(
          i,
          p,
          w === "would" || w === "could" || w === "should"
            ? "conditional perfect"
            : "modal perfect",
        );
      return;
    }
    if (HAVE.has(w) || HAD.has(w)) {
      const p = participleAfter(tokens, i + 1);
      if (p === undefined) return;
      if (HAD.has(w)) add(i, p, "past perfect");
      else add(i, p, "present perfect");
    }
  });
  return spans;
}

function wordSpans(tokens: readonly Token[], nativeLang: string): PrioritySpan[] {
  const spans: PrioritySpan[] = [];
  tokens.forEach((t, i) => {
    const lemma = IRREGULAR_VERB_FORMS.get(t.normal);
    if (lemma !== undefined && !BASIC_VERBS.has(lemma) && !HOMOGRAPHS.has(t.normal)) {
      spans.push({ start: i, end: i + 1, category: "irregular-verb", note: lemma });
    }
    if (SLANG.has(t.normal)) spans.push({ start: i, end: i + 1, category: "slang" });
    const meaning = nativeLang === "es" ? FALSE_FRIENDS_ES.get(t.normal) : undefined;
    if (meaning !== undefined) {
      spans.push({ start: i, end: i + 1, category: "false-friend", note: meaning });
    }
  });
  return spans;
}

/** Expressions from the MWE finder that belong to a priority category (collocations and structures do not). */
function expressionSpans(mwes: readonly Mwe[]): PrioritySpan[] {
  return mwes.flatMap((m) =>
    m.category === "collocation" || m.category === "structure"
      ? []
      : [{ start: m.start, end: m.end, category: m.category, note: m.canonical }],
  );
}

/** All priority-category items in a line, in reading order. */
export function findPrioritiesEn(
  tokens: readonly Token[],
  mwes: readonly Mwe[],
  nativeLang: string,
): PrioritySpan[] {
  return [
    ...expressionSpans(mwes),
    ...wordSpans(tokens, nativeLang),
    ...tensePatterns(tokens),
  ].sort((a, b) => a.start - b.start || a.end - b.end);
}
