import type { StoredTrack } from "@lumiglot/core";
import type { TvTrackKind } from "@lumiglot/subtitles";

/**
 * Providers whose subtitles may be saved as a changed file. Only the user's own uploads: the
 * OpenSubtitles terms could not be read (ADR-0016, PROGRESS "Blockers"). The maintainer adds
 * "opensubtitles" here if the terms allow it.
 */
export const EXPORT_ALLOWED_PROVIDERS: readonly string[] = ["manual"];

export type ExportRefusal = "provider" | "nativeProvider";

/** Why a file cannot be made from this track, or null. Dual files also use the native track. */
export function exportRefusal(track: StoredTrack, kind: TvTrackKind): ExportRefusal | null {
  if (!EXPORT_ALLOWED_PROVIDERS.includes(track.source.provider)) return "provider";
  const native = track.native;
  if (kind === "dual" && native && !EXPORT_ALLOWED_PROVIDERS.includes(native.source.provider)) {
    return "nativeProvider";
  }
  return null;
}

export type ExportBlock =
  `refused.${ExportRefusal}` | "needNative" | "needSpanish" | "needWords" | null;

/** What stops this kind of file from being made now (message key suffix), or null. */
export function exportBlock(
  track: StoredTrack,
  kind: TvTrackKind,
  context: { glossLangOk: boolean; wordsReady: boolean },
): ExportBlock {
  const refusal = exportRefusal(track, kind);
  if (refusal !== null) return `refused.${refusal}`;
  if (kind === "dual") return track.native ? null : "needNative";
  if (!context.glossLangOk) return "needSpanish";
  return context.wordsReady ? null : "needWords";
}
