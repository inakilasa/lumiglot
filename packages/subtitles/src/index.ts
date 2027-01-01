// Public API of @lumiglot/subtitles. Export only from this file.

export { type AlignedPair, type Alignment, type AlignOptions, alignTracks } from "./align";
export { estimateOffset, type OffsetOptions } from "./align-offset";
export { SUBTITLE_LIMITS, type SubtitleErrorCode, SubtitleParseError } from "./limits";
export { type PairingSource, pairNativeTrack } from "./pairing";
export { detectFormat, type ParsedSubtitles, parseSubtitles, type SubtitleFormat } from "./parse";
export { serializeSrt, serializeVtt } from "./serialize";
export { formatTimestamp, parseTimestamp } from "./timestamp";
export {
  activeCueIndex,
  applyTimeMap,
  fpsTimeMap,
  IDENTITY_TIME_MAP,
  lastStartedCueIndex,
  linesAround,
  mapTime,
  offsetTimeMap,
  type TimeMap,
  timeMapFromPoints,
  type VisibleLines,
  visibleLines,
} from "./timing";
export {
  buildTvCues,
  MAX_WORDS_PER_CUE,
  type TvExportInput,
  type TvGloss,
  type TvGroup,
  type TvTrackKind,
} from "./tv/build";
export { languageSuffix, safeTitle, suggestFileName } from "./tv/filename";
export { LINE_CHARS, MAX_LINES, MAX_LINES_WORDS_ONLY, wrapText } from "./tv/layout";
export { sanitizeText } from "./tv/sanitize";
export { serializeTvSrt } from "./tv/srt";
