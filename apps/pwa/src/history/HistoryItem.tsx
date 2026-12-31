import type { HistoryEntry } from "@lumiglot/core";
import { useId, useState } from "react";
import { filmColour } from "../app/film-colour";
import type { Translate } from "../i18n/i18n";
import { Icon } from "../ui/Icon";
import { Picture } from "../ui/Picture";
import type { Selection } from "../watch/flow";
import { TaskStatus } from "../watch/TaskStatus";
import { episodeCode, nextEpisodeRef, offeredPosition } from "./entry";
import { fill } from "./fill";
import type { OpenFilm } from "./open-film";
import { useNextEpisode } from "./useNextEpisode";
import { formatPosition, formatWhen } from "./when";

interface Props {
  entry: HistoryEntry;
  /** The last film, shown big as the cover of the screen; the others are rows. */
  cover: boolean;
  /** This film is the one open now. */
  openFilm: OpenFilm | null;
  t: Translate;
  locale: string;
  now: number;
  onOpen: (entry: HistoryEntry, positionMs?: number) => void;
  onNext: (selection: Selection, lang: string) => void;
  onRemove: (entry: HistoryEntry) => void;
}

function what(entry: HistoryEntry, t: Translate): string {
  if (entry.episode) return episodeCode(entry.episode.season, entry.episode.number);
  if (entry.kind === "file") return t("history.file");
  return entry.year ? String(entry.year) : "";
}

function meta(
  entry: HistoryEntry,
  position: number | undefined,
  t: Translate,
  locale: string,
  now: number,
): string[] {
  const resume =
    position === undefined ? "" : fill(t("history.resumeFrom"), { time: formatPosition(position) });
  return [resume, what(entry, t), formatWhen(entry.lastOpenedAt, now, locale)].filter(Boolean);
}

/**
 * One remembered title in its own colour. One tap goes on where it was; what is rarely needed
 * (from the beginning, remove) waits behind the dots. A series offers its next episode in sight.
 */
export function HistoryItem(props: Props) {
  const { entry, cover, openFilm, t, onOpen, onNext, onRemove } = props;
  const [more, setMore] = useState(false);
  const moreId = useId();
  const { busy, error, detail, missing, goNext } = useNextEpisode(entry, props.locale, onNext);
  const position = offeredPosition(entry);
  const next = nextEpisodeRef(entry);
  const facts = openFilm
    ? [t("filmBar.label"), entry.episode && what(entry, t), formatPosition(openFilm.timeMs)].filter(
        Boolean,
      )
    : meta(entry, position, t, props.locale, props.now);

  return (
    <li
      className={cover ? "history-item cover on-field" : "history-item"}
      data-film={filmColour(entry.title)}
    >
      <button
        type="button"
        className="history-open"
        onClick={() => (openFilm ? openFilm.onBack() : onOpen(entry, position))}
      >
        <span className={cover ? "cover-art" : "film-tile"} aria-hidden="true">
          <Picture path={entry.poster} width={cover ? 780 : 185} eager={cover} />
        </span>
        <span className="history-title">
          {openFilm && <span className="visually-hidden">{t("filmBar.back")}: </span>}
          {entry.title}
        </span>
        <span className="history-meta">{facts.join(" · ")}</span>
        {cover && (
          <span className="cover-play" aria-hidden="true">
            <Icon name="play" />
          </span>
        )}
      </button>
      <button
        type="button"
        className="history-more"
        aria-label={fill(t("history.options"), { title: entry.title })}
        aria-expanded={more}
        aria-controls={more ? moreId : undefined}
        onClick={() => setMore(!more)}
      >
        <Icon name="more" />
      </button>
      {(next || more) && (
        <div className="history-actions" id={moreId}>
          {next && (
            <button type="button" disabled={busy} onClick={() => void goNext()}>
              {fill(t("history.next"), { code: episodeCode(next.season, next.number) })}
            </button>
          )}
          {more && position !== undefined && (
            <button type="button" onClick={() => onOpen(entry)}>
              {t("history.fromStart")}
            </button>
          )}
          {more && (
            <button
              type="button"
              aria-label={fill(t("history.removeLabel"), { title: entry.title })}
              onClick={() => onRemove(entry)}
            >
              {t("history.remove")}
            </button>
          )}
        </div>
      )}
      {(busy || error) && <TaskStatus busy={busy} error={error} detail={detail} t={t} />}
      {missing && (
        <p role="alert" className="feedback error">
          {t("history.nextMissing")}
        </p>
      )}
    </li>
  );
}
