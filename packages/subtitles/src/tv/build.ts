import type { Cue } from "@lumiglot/core";
import { applyTimeMap, IDENTITY_TIME_MAP, type TimeMap } from "../timing";
import { type Draft, draftsToCues, removeOverlaps } from "./draft";
import { dualParts, hintParts, type TvGloss, wordsOnlyParts } from "./parts";
import { isNonSpeech, sanitizeText, spokenText } from "./sanitize";

export { MAX_WORDS_PER_CUE, type TvGloss } from "./parts";

export type TvTrackKind = "dual" | "originalPlusWords" | "wordsOnly";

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
  const original = group.cues.flatMap((cue) => sanitizeText(cue.text));
  if (input.kind === "dual") {
    return { ...span, parts: dualParts(original, group.native.flatMap(sanitizeText)) };
  }
  const speech = original
    .filter((line) => !isNonSpeech(line))
    .map(spokenText)
    .join(" ");
  const items = speech === "" ? [] : (input.glosses?.(speech) ?? []);
  if (input.kind === "wordsOnly") {
    return { ...span, parts: wordsOnlyParts(items, speech.length + 1) };
  }
  return { ...span, parts: hintParts(original, items) };
}

/** Cues ready to be written as a TV subtitle file (see ADR-0016); pure and linear in the cue count. */
export function buildTvCues(input: TvExportInput): Cue[] {
  const map = input.timeMap ?? IDENTITY_TIME_MAP;
  const drafts: Draft[] = [];
  for (const group of input.groups) {
    const shifted = applyTimeMap(group.cues, map);
    const draft = toDraft(input, { cues: shifted, native: group.native });
    if (draft !== undefined && draft.parts.length > 0) drafts.push(draft);
  }
  return draftsToCues(removeOverlaps(drafts));
}
