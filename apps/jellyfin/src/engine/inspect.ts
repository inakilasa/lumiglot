// Looks at a subtitle text before it is used: what it says and whether its times fit the film.
import type { Cue } from "@lumiglot/core";
import { estimateOffset, parseSubtitles } from "@lumiglot/subtitles";

const SAMPLE_LINES = 4;
const NEAR_MS = 400;
/** Two tracks of the same film start this share of their lines together; of another film, far fewer. */
const MIN_AGREEMENT = 0.5;
/** Smaller differences are two people timing the same words. */
const MIN_OFFSET_MS = 300;

const parsed = (text: string): readonly Cue[] => {
  try {
    return parseSubtitles(text).cues;
  } catch {
    return [];
  }
};

/** Lines from the middle: the first ones are often credits. */
export function sample(text: string): string[] {
  const cues = parsed(text);
  const start = Math.max(0, Math.floor(cues.length / 2) - SAMPLE_LINES / 2);
  return cues.slice(start, start + SAMPLE_LINES).map((cue) => cue.text);
}

/** Share of `cues` that start, once moved, when a line of `reference` starts. Both in time order. */
function agreement(reference: readonly Cue[], cues: readonly Cue[], offsetMs: number): number {
  let at = 0;
  let together = 0;
  for (const cue of cues) {
    const start = cue.startMs + offsetMs;
    while (at < reference.length && (reference[at]?.startMs ?? 0) < start - NEAR_MS) at += 1;
    const near = reference[at];
    if (near && near.startMs <= start + NEAR_MS) together += 1;
  }
  return together / Math.max(1, Math.min(cues.length, reference.length));
}

export function inspect(text: string, reference: string): { lines: number; offsetMs: number } {
  const cues = parsed(text);
  const own = reference === "" ? [] : parsed(reference);
  const offsetMs = estimateOffset(own, cues);
  const isSure =
    Math.abs(offsetMs) >= MIN_OFFSET_MS && agreement(own, cues, offsetMs) >= MIN_AGREEMENT;
  return { lines: cues.length, offsetMs: isSure ? offsetMs : 0 };
}
