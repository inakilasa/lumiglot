import { t, uiLanguage } from "../shared/i18n";
import type { Source, Track } from "../shared/schemas";

const names = new Intl.DisplayNames([uiLanguage], { type: "language", fallback: "none" });

/** "Inglés" for en or eng; null when the file does not say its language. */
export function languageName(code: string | null | undefined): string | null {
  if (!code || code === "und") return null;
  try {
    const name = names.of(code) ?? code;
    return name.charAt(0).toUpperCase() + name.slice(1);
  } catch {
    return code;
  }
}

export const trackName = (track: Track): string => languageName(track.language) ?? t.noLanguage;

/** What tells one track from another: its title, where it is and who it is for. */
export const trackDetail = (track: Track): string =>
  [
    track.title,
    track.external ? t.besideFilm : t.insideFilm,
    track.forced && t.forcedTrack,
    track.hearingImpaired && t.hearingImpaired,
    !track.readable && t.pictureTrack,
  ]
    .filter(Boolean)
    .join(" · ");

/** What is used now, in a few words. */
export function sourceName(source: Source | null | undefined, tracks: readonly Track[]): string {
  if (!source) return t.noneChosen;
  if (source.kind === "file") return source.name;
  const track = tracks.find(({ key }) => key === source.key);
  if (!track) return t.noneChosen;
  return [trackName(track), track.title].filter(Boolean).join(" · ");
}
