// The subtitles of the shared tab as they travel to a phone (M8-T5a): times, text and, when the page
// has a second track in the learner's language, the line that is on at the same moment. Pure.
import type { Cue } from "@lumiglot/core";
import { activeCueIndex } from "@lumiglot/subtitles";
import { MAX_CUE_TEXT, MAX_CUES } from "./feed-messages";

export interface WireLine {
  s: number;
  e: number;
  text: string;
  n?: string | undefined;
}

const MAX_FILM_MS = 48 * 3_600_000;
const clamp = (ms: number) => Math.min(Math.max(0, Number.isFinite(ms) ? ms : 0), MAX_FILM_MS);

/** The native cue on screen in the middle of `cue`, if any. */
function nativeLine(native: readonly Cue[], cue: Cue): string | undefined {
  if (native.length === 0) return undefined;
  const index = activeCueIndex(native, (cue.startMs + cue.endMs) / 2);
  const text = index >= 0 ? native[index]?.text.trim() : undefined;
  return text ? text.slice(0, MAX_CUE_TEXT) : undefined;
}

export function wireLines(cues: readonly Cue[], native: readonly Cue[] = []): WireLine[] {
  return cues.slice(0, MAX_CUES).map((cue) => {
    const s = clamp(cue.startMs);
    const n = nativeLine(native, cue);
    return {
      s,
      e: Math.max(s, clamp(cue.endMs)),
      text: cue.text.slice(0, MAX_CUE_TEXT),
      ...(n ? { n } : {}),
    };
  });
}

/** Same lines, same id: the phone keeps the track it has; any change (offset, file) is a new id. */
export async function trackId(lang: string, lines: readonly WireLine[]): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify([lang, lines]));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)).slice(0, 16);
  return `x${btoa(String.fromCharCode(...digest))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "")}`;
}
