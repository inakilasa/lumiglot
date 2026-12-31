import type { HistoryEntry } from "@lumiglot/core";
import { useState } from "react";
import type { Translate } from "../i18n/i18n";
import type { Selection } from "../watch/flow";
import { TaskStatus } from "../watch/TaskStatus";
import { episodeCode, nextEpisodeRef, offeredPosition } from "./entry";
import { fill } from "./fill";
import { PositionChoice } from "./PositionChoice";
import { useNextEpisode } from "./useNextEpisode";
import { formatWhen } from "./when";

interface Props {
  entry: HistoryEntry;
  t: Translate;
  locale: string;
  now: number;
  onOpen: (entry: HistoryEntry, positionMs?: number) => void;
  onNext: (selection: Selection, lang: string) => void;
  onRemove: (entry: HistoryEntry) => void;
}

function meta(entry: HistoryEntry, t: Translate, locale: string, now: number): string {
  const what = entry.episode
    ? episodeCode(entry.episode.season, entry.episode.number)
    : entry.kind === "file"
      ? t("history.file")
      : entry.year
        ? String(entry.year)
        : "";
  const when = formatWhen(entry.lastOpenedAt, now, locale);
  const resume = offeredPosition(entry) === undefined ? "" : t("history.continue");
  return [what, resume, when].filter(Boolean).join(" · ");
}

/** One remembered title: one tap resumes, series also offer the next episode. Text only. */
export function HistoryItem({ entry, t, locale, now, onOpen, onNext, onRemove }: Props) {
  const [choosing, setChoosing] = useState(false);
  const { busy, error, detail, missing, goNext } = useNextEpisode(entry, onNext);
  const position = offeredPosition(entry);
  const next = nextEpisodeRef(entry);

  return (
    <li className="history-item">
      <button
        type="button"
        className="history-open"
        aria-expanded={position === undefined ? undefined : choosing}
        onClick={() => (position === undefined ? onOpen(entry) : setChoosing(!choosing))}
      >
        <span className="history-title">{entry.title}</span>
        <span className="history-meta">{meta(entry, t, locale, now)}</span>
      </button>
      {choosing && position !== undefined && (
        <PositionChoice
          t={t}
          position={position}
          onContinue={() => onOpen(entry, position)}
          onStart={() => onOpen(entry)}
        />
      )}
      <div className="history-actions">
        {next && (
          <button type="button" disabled={busy} onClick={() => void goNext()}>
            {fill(t("history.next"), { code: episodeCode(next.season, next.number) })}
          </button>
        )}
        <button
          type="button"
          className="quiet"
          aria-label={fill(t("history.removeLabel"), { title: entry.title })}
          onClick={() => onRemove(entry)}
        >
          {t("history.remove")}
        </button>
      </div>
      {(busy || error) && <TaskStatus busy={busy} error={error} detail={detail} t={t} />}
      {missing && (
        <p role="alert" className="feedback error">
          {t("history.nextMissing")}
        </p>
      )}
    </li>
  );
}
