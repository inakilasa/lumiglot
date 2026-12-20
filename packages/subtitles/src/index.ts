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
