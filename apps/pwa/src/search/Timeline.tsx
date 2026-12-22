import { formatClock } from "@lumiglot/core";
import type { Translate } from "../i18n/i18n";
import { labelRows, timelinePercent } from "./search-layout";
import type { EnvelopePeak, SearchLock, SearchPlace } from "./search-state";

/** Neighbours closer than this (percent of the timeline) take different label rows. */
const LABEL_GAP = 19;

interface Mark {
  key: string;
  mediaMs: number;
  strength: number;
  leader: boolean;
  fading: boolean;
  rank: number | null;
  placeId?: string;
}

function marksOf(
  places: readonly SearchPlace[],
  peaks: readonly EnvelopePeak[],
  lock: SearchLock | null,
): Mark[] {
  if (lock && lock.placeId === null) {
    return [
      { key: "lock", mediaMs: lock.mediaMs, strength: 1, leader: true, fading: false, rank: null },
    ];
  }
  if (places.length > 0) {
    return places.map((p) => ({
      key: p.id,
      mediaMs: p.mediaMs,
      strength: p.strength,
      leader: p.rank === 0 && !p.fading,
      fading: p.fading,
      rank: p.fading ? null : p.rank + 1,
      placeId: p.id,
    }));
  }
  return peaks.map((p, i) => ({
    key: `peak${i}`,
    mediaMs: p.mediaMs,
    strength: Math.min(1, Math.max(0, p.score)),
    leader: i === 0,
    fading: false,
    rank: i + 1,
  }));
}

interface Props {
  places: readonly SearchPlace[];
  peaks: readonly EnvelopePeak[];
  lock: SearchLock | null;
  filmMs: number;
  t: Translate;
}

/** The film from 0 to its end; each mark is a place the engine ranks, taller/brighter = stronger. */
export function Timeline({ places, peaks, lock, filmMs, t }: Props) {
  const marks = marksOf(places, peaks, lock);
  const percents = marks.map((m) => timelinePercent(m.mediaMs, filmMs));
  const rows = labelRows(percents, LABEL_GAP);
  const bands = Math.max(1, ...rows.map((r) => r + 1));
  return (
    <div
      className="search-timeline"
      role="img"
      aria-label={t("search.timeline")}
      style={{ "--rows": bands } as React.CSSProperties}
    >
      <div className="search-marks">
        {marks.map((m, i) => {
          const left = percents[i] ?? 0;
          const edge = left < 9 ? "start" : left > 91 ? "end" : "mid";
          return (
            <div
              key={m.key}
              className={`search-mark${m.leader ? " leader" : ""}${m.fading ? " fading" : ""}`}
              style={
                {
                  left: `${left}%`,
                  "--s": m.strength,
                  "--row": rows[i] ?? 0,
                } as React.CSSProperties
              }
            >
              <span className="search-tag" data-edge={edge}>
                {m.rank !== null && <b>{m.rank}</b>} {formatClock(m.mediaMs)}
              </span>
              <span className="search-bar" data-place-id={m.placeId} />
            </div>
          );
        })}
      </div>
      <div className="search-axis">
        <span>{formatClock(0)}</span>
        <span>{formatClock(filmMs)}</span>
      </div>
    </div>
  );
}
