import type { Cue } from "@lumiglot/core";
import { applyTimeMap, IDENTITY_TIME_MAP, type TimeMap } from "../timing";
import { type Draft, draftsToCues, removeOverlaps } from "./draft";
import { wrapText, wrapUnits } from "./layout";
import { isNonSpeech, sanitizeLine, sanitizeText, spokenText } from "./sanitize";

export type TvTrackKind = "dual" | "originalPlusWords" | "wordsOnly";

/** A hard word (or expression) and its meaning, from the offline dictionary. */
export interface TvGloss {
  surface: string;
  gloss: string;
}

/** Cues of the original track that the learner's-language lines belong to (may be several). */
export interface TvGroup {
  cues: readonly Cue[];
  native: readonly string[];
}

export interface TvExportInput {
  kind: TvTrackKind;
  groups: readonly TvGroup[];
  /** Hard words of a line of speech; only used by the two word kinds. */
  glosses?: (speech: string) => readonly TvGloss[];
  /** Time correction for the subtitle file (not the phone clock). */
  timeMap?: TimeMap;
}

/** Hard words shown with one cue, so a hint never fills the screen. */
export const MAX_WORDS_PER_CUE = 4;

const wrapLines = (lines: readonly string[]) => lines.flatMap((line) => wrapText(line));

function hintBlock(items: readonly TvGloss[]): string[] {
  const units = items
    .slice(0, MAX_WORDS_PER_CUE)
    .map((item) => `${sanitizeLine(item.surface)} = ${sanitizeLine(item.gloss)}`);
  return wrapUnits(units, undefined, " · ");
}

function groupSpan(cues: readonly Cue[]): { startMs: number; endMs: number } | undefined {
  if (cues.length === 0) return undefined;
  return {
    startMs: Math.min(...cues.map((c) => c.startMs)),
    endMs: Math.max(...cues.map((c) => c.endMs)),
  };
}

function toDraft(input: TvExportInput, group: TvGroup): Draft | undefined {
  const span = groupSpan(group.cues);
  if (span === undefined) return undefined;
  const lines = group.cues.flatMap((cue) => sanitizeText(cue.text));
  const original = wrapLines(lines);
  if (input.kind === "dual") {
    const native = wrapLines(group.native.flatMap(sanitizeText));
    return { ...span, blocks: [original, native].filter((b) => b.length > 0) };
  }
  const speech = lines
    .filter((line) => !isNonSpeech(line))
    .map(spokenText)
    .join(" ");
  const items = speech === "" ? [] : (input.glosses?.(speech) ?? []);
  const hint = items.length > 0 ? hintBlock(items) : [];
  if (input.kind === "wordsOnly") return hint.length > 0 ? { ...span, blocks: [hint] } : undefined;
  return { ...span, blocks: [original, hint].filter((b) => b.length > 0) };
}

/** Cues ready to be written as a TV subtitle file (see ADR-0016); pure and linear in the cue count. */
export function buildTvCues(input: TvExportInput): Cue[] {
  const map = input.timeMap ?? IDENTITY_TIME_MAP;
  const drafts: Draft[] = [];
  for (const group of input.groups) {
    const shifted = applyTimeMap(group.cues, map);
    const draft = toDraft(input, { cues: shifted, native: group.native });
    if (draft !== undefined && draft.blocks.length > 0) drafts.push(draft);
  }
  return draftsToCues(removeOverlaps(drafts));
}
