// The system voice as a model of the line (speechSynthesis). Synthetic, never the film's audio,
// and only a voice that runs on this device: a remote voice would send the line's text away.

/** What the app needs from a `SpeechSynthesisVoice`. */
export interface VoiceLike {
  readonly lang: string;
  readonly localService: boolean;
  readonly default: boolean;
}

export type VoiceChoice<V extends VoiceLike> =
  | { readonly kind: "local"; readonly voice: V }
  | { readonly kind: "remote-only" }
  | { readonly kind: "none" };

/** "en_US" / "EN-us" → "en-us". */
const tag = (lang: string) => lang.replace(/_/g, "-").toLowerCase();
const base = (lang: string) => tag(lang).split("-")[0] ?? "";

/**
 * A local voice for `lang`: the same region first (en-GB for en-GB), then the default voice,
 * then any of the language. If only remote voices speak it: `remote-only` (not used).
 */
export function pickVoice<V extends VoiceLike>(voices: readonly V[], lang: string): VoiceChoice<V> {
  const want = tag(lang);
  const same = voices.filter((voice) => base(voice.lang) === base(want) && base(want) !== "");
  const local = same.filter((voice) => voice.localService);
  const rank = (voice: V) => (tag(voice.lang) === want ? 0 : 2) + (voice.default ? 0 : 1);
  const best = [...local].sort((a, b) => rank(a) - rank(b))[0];
  if (best) return { kind: "local", voice: best };
  return same.length > 0 ? { kind: "remote-only" } : { kind: "none" };
}
