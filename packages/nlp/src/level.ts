// Level hint by lemma (M4-T1c): "running" is as known as "run".
import { CEFR_RANK_CUTOFF, type CefrLevel } from "./frequency";
import type { LanguagePack } from "./pack";
import type { Token } from "./token";

const HAS_LETTER = /\p{L}/u;
const CAPITALISED = /^\p{Lu}/u;
// The frequency list splits contractions at the apostrophe ("don't" → "don").
const CLITIC = /^(.+)'(?:s|t|ll|d|re|ve|m)$/;

function lemmaRank(token: Token, pack: LanguagePack): number | undefined {
  const direct = pack.frequencyRank(pack.lemma(token));
  if (direct !== undefined) return direct;
  const stem = CLITIC.exec(token.normal)?.[1];
  if (stem === undefined) return undefined;
  return pack.frequencyRank(pack.lemma({ ...token, text: stem, normal: stem }));
}

/**
 * Whether to highlight (`word` is one word; only its first token is ranked) a word for a learner at `level`: its lemma is rarer than the level's
 * cutoff or unlisted. Capitalised words are skipped (mostly names in films), as in `isAboveLevel`.
 */
export function isAboveLevelByLemma(word: string, pack: LanguagePack, level: CefrLevel): boolean {
  if (!HAS_LETTER.test(word) || CAPITALISED.test(word)) return false;
  const token = pack.tokenize(word)[0];
  if (token === undefined) return false;
  const rank = lemmaRank(token, pack);
  const own = pack.ownLevel?.(pack.lemma(token));
  if (own === "A1") return false;
  if (own !== undefined && CEFR_RANK_CUTOFF[own] > CEFR_RANK_CUTOFF[level]) return true;
  return rank === undefined || rank > CEFR_RANK_CUTOFF[level];
}
