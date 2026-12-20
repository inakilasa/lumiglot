import type { Cue, NativeTrack } from "@lumiglot/core";
import { alignTracks } from "./align";

export interface PairingSource {
  lang: string;
  source: { provider: string; ref: string };
}

/**
 * Aligns a native-language track to the primary one and returns it in the stored shape.
 * Text is copied as is (untrusted: render as text only). Time is linear in the cue count.
 */
export function pairNativeTrack(
  primary: readonly Cue[],
  nativeCues: readonly Cue[],
  info: PairingSource,
  createdAt: number,
): NativeTrack {
  const { offsetMs, pairs } = alignTracks(primary, nativeCues);
  return {
    lang: info.lang,
    source: info.source,
    offsetMs: Math.round(offsetMs),
    createdAt,
    lines: pairs.map((pair) => ({
      primaryIds: pair.primary.map((cue) => cue.id),
      native: pair.secondary.map((cue) => cue.text),
      confidence: pair.confidence,
    })),
  };
}
