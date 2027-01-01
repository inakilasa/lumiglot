// Public API of @lumiglot/nlp. Export only from this file.

export { type DictionaryResult, lookupSelection } from "./dictionary/entries";
export {
  type Dictionary,
  type DictionarySense,
  lookupDictionary,
  MAX_DICTIONARY_CHARS,
  parseDictionary,
} from "./dictionary/format";
export {
  DIFFICULTY_LABELS,
  type DifficultyLabel,
  type TrackDifficulty,
  trackDifficulty,
} from "./difficulty";
export { type IsKnownWord, lemmatizeEn } from "./en/lemma";
export { normalizeEn } from "./en/normalize";
export { englishPack } from "./en/pack";
export { tokenizeEn } from "./en/tokenize";
export { spanishPack } from "./es/pack";
export { expressionAt, isExpressionToLearn, offsetsToMark } from "./expressions";
export { type FormTable, parseFormTable } from "./form-table";
export { type LemmaTable, parseLemmaTable } from "./fr/lemma";
export { frenchPack } from "./fr/pack";
export {
  CEFR_RANK_CUTOFF,
  type CefrLevel,
  type FrequencyList,
  isAboveLevel,
  parseFrequencyList,
  wordRank,
} from "./frequency";
export {
  GLOSSARY_SIZE,
  type GlossaryItem,
  glossaryItems,
  pushGlossary,
  shortGloss,
} from "./glossary";
export { type LemmaTableIt, parseLemmaTableIt } from "./it/lemma";
export { italianPack } from "./it/pack";
export { KEY_WORDS, type KeyWord, type KeyWordLearner, keyWords } from "./key-words";
export {
  applyEvidence,
  EXPOSURE_CAP,
  isLikelyUnknown,
  KNOWN_THRESHOLD,
  type KnownWordProfile,
  type LexemeStatus,
  lemmaKey,
  lexemeId,
  lexemeMap,
  MAX_EVIDENCE,
  MAX_LEMMA_LENGTH,
  type ReviewGrade,
  type WordEvidence,
} from "./known-words";
export {
  buildPack,
  isStudyLang,
  STUDY_LANGS,
  type StudyLang,
  studyLangOf,
  type WordLists,
} from "./languages";
export { isAboveLevelByLemma } from "./level";
export { type AutoNativeMode, autoNativeMode, lineHasHardWords } from "./native-mode";
export {
  enabledCategories,
  keepEnabled,
  type LanguagePack,
  type Mwe,
  type MweCategory,
  NO_PRIORITIES,
  PRIORITY_CATEGORIES,
  type PriorityCategory,
  type PrioritySpan,
  togglePriority,
} from "./pack";
export { checkPack } from "./pack-contract";
export {
  buildPlacementItems,
  PLACEMENT_PSEUDO_WORDS,
  PLACEMENT_REAL_WORDS,
  type PlacementItem,
  type PlacementResult,
  PSEUDO_WORDS,
  scorePlacement,
} from "./placement";
export { type Segment, type Selection, segmentLine, selectionText } from "./segment";
export {
  type ComparedPart,
  compareSpokenLine,
  type LineComparison,
  MAX_COMPARED_CHARS,
  type SpokenWordStatus,
} from "./shadow/compare-line";
export {
  type DictionaryStatus,
  effectiveMode,
  glossLangOf,
  type LegacyDisplay,
  type ModeContext,
  type ModeLayers,
  type ModeNotice,
  modeLayers,
  modeNotice,
  readsGlosses,
  SUBTITLE_MODES,
  type SubtitleMode,
} from "./subtitle-modes";
export type { Token } from "./token";
