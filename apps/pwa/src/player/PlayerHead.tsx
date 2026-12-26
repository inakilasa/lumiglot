import { formatClock } from "@lumiglot/core";
import type { TrackDifficulty } from "@lumiglot/nlp";
import type { Translate } from "../i18n/i18n";
import { DifficultyBadge } from "./DifficultyBadge";

export type SyncState = "idle" | "paused" | "running" | "listening";

/** Title, film time and how the time is kept, in one quiet line above the subtitle. */
export function PlayerHead({
  title,
  timeMs,
  state,
  difficulty,
  t,
}: {
  title: string;
  timeMs: number;
  state: SyncState;
  difficulty: TrackDifficulty | undefined;
  t: Translate;
}) {
  const seconds = Math.floor(timeMs / 1000);
  return (
    <header className="player-head">
      <h2 id="player-title">{title}</h2>
      <p className="clock">
        <span className="visually-hidden">{t("player.time")}: </span>
        <time dateTime={`PT${seconds}S`}>{formatClock(timeMs)}</time>
      </p>
      <p className="player-state">
        <span
          className={state === "listening" || state === "running" ? "state-dot on" : "state-dot"}
          aria-hidden="true"
        />
        {t(`player.state.${state}`)}
      </p>
      {difficulty && <DifficultyBadge difficulty={difficulty} t={t} />}
    </header>
  );
}
