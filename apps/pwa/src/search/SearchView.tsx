import type { Cue } from "@lumiglot/core";
import { formatClock } from "@lumiglot/core";
import { useEffect, useRef, useState } from "react";
import type { Translate } from "../i18n/i18n";
import { HeardWords } from "./HeardWords";
import { highlightLine } from "./search-layout";
import type { SearchPlace, SearchState } from "./search-state";
import { Timeline } from "./Timeline";
import { useFlights } from "./useFlights";
import "./search.css";

const SHOWN_LINES = 3;
const LEVEL_FLOOR_DB = -60;
const LEVEL_CEIL_DB = -10;

interface Props {
  state: SearchState;
  cues: readonly Cue[];
  lang: string;
  onRetry: () => void;
  /** Blind listening: no subtitle text, no heard words; only places and times. */
  textless?: boolean;
  t: Translate;
}

/** Takes the subtitles' place while the film is being located. Real engine data only. */
export function SearchView({ state, cues, lang, onRetry, textless = false, t }: Props) {
  const root = useRef<HTMLDivElement>(null);
  useFlights(root, state.flights, state.flightSeq);
  const live = useAnnouncement(state, t);
  const withWords = state.model === "ready" || state.windows > 0;
  const leading = state.places.filter((p) => !p.fading).slice(0, SHOWN_LINES);
  return (
    <div ref={root} className="search-view" data-status={state.status}>
      <p className="visually-hidden" role="status" aria-live="polite">
        {live}
      </p>
      <p className="search-status" aria-hidden="true">
        {headline(state, t)}
      </p>
      {withWords && (textless || state.words.length === 0) && state.status === "listening" && (
        <LevelBar levelDb={state.levelDb} label={t("search.level")} />
      )}
      {!withWords && <p className="search-note">{t("search.noModel")}</p>}
      {state.model === "failing" && <p className="search-note">{t("search.failing")}</p>}
      {withWords && !textless && <HeardWords words={state.words} places={state.places} t={t} />}
      <Timeline
        places={state.places}
        peaks={withWords ? [] : state.peaks}
        lock={state.lock}
        filmMs={state.filmMs}
        t={t}
      />
      <ol className="search-lines" lang={lang}>
        {leading.map((p) => (
          <PlaceLine
            key={p.id}
            place={p}
            cue={p.cue === null || textless ? undefined : cues[p.cue]}
          />
        ))}
      </ol>
      {state.status === "not-found" && <NotFound onRetry={onRetry} t={t} />}
    </div>
  );
}

function headline(state: SearchState, t: Translate): string {
  if (state.status === "locked" && state.lock) {
    return `${t("search.locked")} · ${formatClock(state.lock.mediaMs)}`;
  }
  if (state.status === "not-found") return t("search.notFound");
  return state.windows === 0 ? t("search.listening") : t("search.searching");
}

function LevelBar({ levelDb, label }: { levelDb: number | null; label: string }) {
  const span = LEVEL_CEIL_DB - LEVEL_FLOOR_DB;
  const level = levelDb === null ? 0 : Math.min(1, Math.max(0, (levelDb - LEVEL_FLOOR_DB) / span));
  return (
    <div className="search-level" role="img" aria-label={label}>
      <span style={{ transform: `scaleX(${level})` }} />
    </div>
  );
}

function PlaceLine({ place, cue }: { place: SearchPlace; cue: Cue | undefined }) {
  const parts = cue ? highlightLine(cue.text, place.matched) : [];
  return (
    <li className={place.rank === 0 ? "search-line leader" : "search-line"}>
      <span className="search-line-time">
        <b>{place.rank + 1}</b> {formatClock(place.mediaMs)}
      </span>
      <span className="search-line-text">
        {parts.map((part, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: parts are rebuilt together and never reordered.
          <span key={i} className={part.hit ? "hit" : undefined}>
            {part.text}
          </span>
        ))}
      </span>
    </li>
  );
}

function NotFound({ onRetry, t }: { onRetry: () => void; t: Translate }) {
  return (
    <div className="search-notfound">
      <p>{t("search.notFoundHint")}</p>
      <button type="button" className="primary" onClick={onRetry}>
        {t("search.retry")}
      </button>
    </div>
  );
}

/** Short status for screen readers: only when the status or the leading place changes. */
function useAnnouncement(state: SearchState, t: Translate): string {
  const [message, setMessage] = useState("");
  const leader = state.places.find((p) => p.rank === 0 && !p.fading);
  const key = `${state.status}|${state.model}|${leader?.id ?? ""}|${state.windows === 0}`;
  const latest = useRef({ state, leader });
  latest.current = { state, leader };
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` stands for the parts that matter.
  useEffect(() => {
    const { state: s, leader: lead } = latest.current;
    if (s.status === "locked" && s.lock) {
      setMessage(`${t("search.locked")} ${formatClock(s.lock.mediaMs)}`);
    } else if (s.status === "not-found") setMessage(t("search.notFound"));
    else if (lead) setMessage(`${t("search.sr.leader")} ${formatClock(lead.mediaMs)}`);
    else if (s.model !== "ready" && s.windows === 0) setMessage(t("search.noModel"));
    else setMessage(t("search.listening"));
  }, [key, t]);
  return message;
}
