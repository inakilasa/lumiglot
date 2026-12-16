// Public API of @lumiglot/nlp. Export only from this file.

export { type IsKnownWord, lemmatizeEn } from "./en/lemma";
export { normalizeEn } from "./en/normalize";
export { tokenizeEn } from "./en/tokenize";
export {
  CEFR_RANK_CUTOFF,
  type CefrLevel,
  type FrequencyList,
  isAboveLevel,
  parseFrequencyList,
  wordRank,
} from "./frequency";
export { type Segment, type Selection, segmentLine, selectionText } from "./segment";
export type { Token } from "./token";
