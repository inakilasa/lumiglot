// Placement test (M4-T5): a short yes/no vocabulary test. Real words are sampled across the
// frequency list; a few made-up words catch learners who say "yes" to everything.
import { CEFR_RANK_CUTOFF, type CefrLevel } from "./frequency";
import type { LanguagePack } from "./pack";

export interface PlacementItem {
  word: string;
  /** Frequency rank of the lemma; undefined for made-up words. */
  rank: number | undefined;
}

export interface PlacementResult {
  level: CefrLevel;
  /** Estimated number of top-frequency lemmas the learner knows, after the false-claim correction. */
  knownRank: number;
  /** Share of made-up words the learner claimed to know (0-1). */
  falseClaimRate: number;
}

/** Hand-written, not English words. */
export const PSEUDO_WORDS: readonly string[] = [
  "flarnish",
  "gorbet",
  "quillent",
  "mishtrop",
  "dravelle",
  "sconder",
  "blimsy",
  "trundlefax",
];

/** The same for French. */
export const PSEUDO_WORDS_FR: readonly string[] = [
  "flornir",
  "gourbette",
  "vrandage",
  "plomitude",
  "cravussier",
  "trindelle",
  "mardouiller",
  "sonchard",
];

/** The same for Italian. */
export const PSEUDO_WORDS_IT: readonly string[] = [
  "sbrandolo",
  "fiorbace",
  "trumella",
  "gavoschio",
  "stronfare",
  "plindotto",
  "cervonda",
  "mugliastro",
];

/** The same for Spanish. */
export const PSEUDO_WORDS_ES: readonly string[] = [
  "brandiflo",
  "golpinar",
  "trumelar",
  "plandorra",
  "cherovio",
  "mustrefar",
  "lanquijo",
  "sorbeduna",
];

const PSEUDO_WORDS_BY_LANG: Readonly<Record<string, readonly string[]>> = {
  fr: PSEUDO_WORDS_FR,
  it: PSEUDO_WORDS_IT,
  es: PSEUDO_WORDS_ES,
};

export const PLACEMENT_REAL_WORDS = 32;
export const PLACEMENT_PSEUDO_WORDS = 6;
const MIN_RANK = 150;
const MAX_RANK = 20_000;
const BASE_FORM = /^\p{Ll}{3,12}$/u;

function shuffled<T>(values: readonly T[], random: () => number): T[] {
  const out = [...values];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** Small deterministic generator, so a test run can be reproduced from its seed. */
function seeded(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 2 ** 32;
  };
}

function bandEdge(index: number, bands: number): number {
  return Math.round(MIN_RANK * (MAX_RANK / MIN_RANK) ** (index / bands));
}

/** Words of one rank band that are base forms (their own lemma) with a lemma rank in the band. */
function bandCandidates(pack: LanguagePack, words: readonly string[], from: number, to: number) {
  return words.slice(from - 1, to).filter((word) => {
    if (!BASE_FORM.test(word)) return false;
    const token = pack.tokenize(word)[0];
    if (token === undefined || pack.lemma(token) !== word) return false;
    // A word that reads the same in the learner's language says nothing about how much was learnt.
    if (pack.ownLevel?.(word) === "A1") return false;
    const rank = pack.frequencyRank(word);
    return rank !== undefined && rank >= from && rank <= to;
  });
}

/**
 * Items for one test: one real word per log-spaced rank band, plus made-up words, shuffled.
 * `words` is the frequency list in rank order (most frequent first).
 */
export function buildPlacementItems(
  pack: LanguagePack,
  words: readonly string[],
  seed: number,
): PlacementItem[] {
  const random = seeded(seed);
  const items: PlacementItem[] = [];
  for (let band = 0; band < PLACEMENT_REAL_WORDS; band++) {
    const candidates = bandCandidates(
      pack,
      words,
      bandEdge(band, PLACEMENT_REAL_WORDS),
      bandEdge(band + 1, PLACEMENT_REAL_WORDS),
    );
    const word = candidates[Math.floor(random() * candidates.length)];
    if (word !== undefined) items.push({ word, rank: pack.frequencyRank(word) });
  }
  const fakes = shuffled(PSEUDO_WORDS_BY_LANG[pack.iso] ?? PSEUDO_WORDS, random).slice(
    0,
    PLACEMENT_PSEUDO_WORDS,
  );
  for (const word of fakes) items.push({ word, rank: undefined });
  return shuffled(items, random);
}

function levelFor(knownRank: number): CefrLevel {
  const levels = Object.entries(CEFR_RANK_CUTOFF) as [CefrLevel, number][];
  let level: CefrLevel = "A1";
  for (const [candidate, cutoff] of levels) if (knownRank >= cutoff) level = candidate;
  return level;
}

/**
 * Level from the answers (`known[i]` answers `items[i]`). Each real word stands for the rank
 * interval around it; the known intervals add up, scaled down by the false-claim rate.
 */
export function scorePlacement(
  items: readonly PlacementItem[],
  known: readonly boolean[],
): PlacementResult {
  const real = items.flatMap((item, i) =>
    item.rank === undefined ? [] : [{ rank: item.rank, known: known[i] === true }],
  );
  const fakes = items.flatMap((item, i) => (item.rank === undefined ? [known[i] === true] : []));
  const falseClaimRate = fakes.length === 0 ? 0 : fakes.filter(Boolean).length / fakes.length;
  real.sort((a, b) => a.rank - b.rank);
  let covered = 0;
  let previousEdge = 0;
  real.forEach((entry, i) => {
    const next = real[i + 1]?.rank;
    const edge = next === undefined ? MAX_RANK : Math.sqrt(entry.rank * next);
    if (entry.known) covered += edge - previousEdge;
    previousEdge = edge;
  });
  const knownRank = Math.round(covered * (1 - falseClaimRate));
  return { level: levelFor(knownRank), knownRank, falseClaimRate };
}
