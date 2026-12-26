import { formatClock } from "@lumiglot/core";
import type { Translate } from "../i18n/i18n";
import type { ListenPhase } from "../mic/mic-session";

export type SyncState = "idle" | "paused" | "running" | "listening";

/** Title, film time and how the time is kept, in one quiet line above the subtitle. */
export function PlayerHead({
  title,
  timeMs,
  state,
  listenPhase,
  t,
}: {
  title: string;
  timeMs: number;
  state: SyncState;
  /** While the phone listens, say what it is doing: «Sync» may already be folded away. */
  listenPhase: ListenPhase;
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
      <p className="player-state" aria-live="polite">
        <span
          className={state === "listening" || state === "running" ? "state-dot on" : "state-dot"}
          aria-hidden="true"
        />
        {listenPhase !== "idle" ? t(`listen.phase.${listenPhase}`) : t(`player.state.${state}`)}
      </p>
    </header>
  );
}
