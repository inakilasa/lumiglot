import type { StoredTrack } from "@lumiglot/core";
import type { WireCue } from "@lumiglot/link";
import { nativeByCue } from "../player/nativeLines";

const MAX_TEXT = 1_000;
const MAX_FILM_MS = 48 * 3_600_000;
const clampMs = (ms: number) => Math.min(Math.max(0, ms), MAX_FILM_MS);

/** The track as it travels to a screen: times, text and, when there is one, the native line. */
export function wireCues(track: StoredTrack): WireCue[] {
  const native = nativeByCue(track.native);
  return track.cues.map((cue) => {
    const start = clampMs(cue.startMs);
    const line = native.get(cue.id)?.slice(0, MAX_TEXT);
    return {
      s: start,
      e: Math.max(start, clampMs(cue.endMs)),
      text: cue.text.slice(0, MAX_TEXT),
      ...(line ? { n: line } : {}),
    };
  });
}
