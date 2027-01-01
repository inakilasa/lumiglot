import type { StoredTrack } from "@lumiglot/core";
import { type CefrLevel, type Dictionary, glossaryItems, type LanguagePack } from "@lumiglot/nlp";
import {
  buildTvCues,
  serializeTvSrt,
  suggestFileName,
  type TimeMap,
  type TvTrackKind,
} from "@lumiglot/subtitles";
import { groupsFromTrack } from "./groups";

export interface WordTools {
  pack: LanguagePack;
  dictionary: Dictionary;
  isHard: (word: string) => boolean;
  level: CefrLevel;
}

export interface TvFile {
  name: string;
  text: string;
  /** Number of cues in the file. */
  count: number;
  preview: { startMs: number; text: string }[];
}

export const PREVIEW_CUES = 4;
export const MAX_SHIFT_SECONDS = 3_600;

/** Seconds typed by the user → a time map, or undefined for "no correction" (also for rubbish). */
export function shiftMap(seconds: number): TimeMap | undefined {
  if (!Number.isFinite(seconds) || seconds === 0) return undefined;
  const clamped = Math.max(-MAX_SHIFT_SECONDS, Math.min(MAX_SHIFT_SECONDS, seconds));
  return { scale: 1, offsetMs: Math.round(clamped * 1000) };
}

/** The file for a track; word kinds need `words`. Pure and linear in the cue count. */
export function makeTvFile(
  track: StoredTrack,
  kind: TvTrackKind,
  words: WordTools | null,
  shiftSeconds: number,
): TvFile {
  const timeMap = shiftMap(shiftSeconds);
  const cues = buildTvCues({
    kind,
    groups: groupsFromTrack(track, kind),
    ...(words
      ? {
          glosses: (line: string) =>
            glossaryItems(line, words.pack, words.dictionary, words.isHard, words.level).map(
              (item) => ({
                surface: item.surface,
                gloss: item.gloss,
              }),
            ),
        }
      : {}),
    ...(timeMap ? { timeMap } : {}),
  });
  return {
    name: suggestFileName(track.title, track.lang),
    text: serializeTvSrt(cues),
    count: cues.length,
    preview: cues.slice(0, PREVIEW_CUES).map(({ startMs, text }) => ({ startMs, text })),
  };
}
