import { formatClock, type StoredTrack } from "@lumiglot/core";
import type { Translate } from "../i18n/i18n";
import { filmColour } from "./film-colour";

/** The open film, in its own colour above the destinations: one tap goes back to it. */
export function FilmBar({
  track,
  timeMs,
  onOpen,
  t,
}: {
  track: StoredTrack;
  timeMs: number;
  onOpen: () => void;
  t: Translate;
}) {
  const title = track.title ?? t("player.title");
  return (
    <aside className="film-bar" aria-label={t("filmBar.label")}>
      <button type="button" className="on-field" data-film={filmColour(title)} onClick={onOpen}>
        <span className="film-bar-title">
          <span className="visually-hidden">{t("filmBar.back")}: </span>
          {title}
        </span>
        <time dateTime={`PT${Math.floor(timeMs / 1000)}S`}>{formatClock(timeMs)}</time>
      </button>
    </aside>
  );
}
