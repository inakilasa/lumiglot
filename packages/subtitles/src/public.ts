// What `npm install @lumiglot/subtitles` exposes (M10-T3). A stable subset of ./index.ts:
// everything that works on plain cues. `pairNativeTrack` is left out on purpose: it returns
// the app's stored-track shape (a zod schema in @lumiglot/core), which is not a public contract.
// A test keeps every name here also exported by ./index.ts.

export { type AlignedPair, type Alignment, type AlignOptions, alignTracks } from "./align";
export { estimateOffset, type OffsetOptions } from "./align-offset";
export { SUBTITLE_LIMITS, type SubtitleErrorCode, SubtitleParseError } from "./limits";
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
export { LINE_CHARS, MAX_LINES, MAX_LINES_WORDS_ONLY } from "./tv/layout";
export { serializeTvSrt } from "./tv/srt";
