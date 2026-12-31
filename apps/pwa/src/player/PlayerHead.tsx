import { formatClock } from "@lumiglot/core";
import type { Translate } from "../i18n/i18n";
import type { ListenPhase } from "../mic/mic-session";
import { Icon } from "../ui/Icon";

export type SyncState = "idle" | "paused" | "running" | "listening";

interface Props {
  title: string;
  timeMs: number;
  state: SyncState;
  /** While the phone listens, say what it is doing: «Sync» may already be folded away. */
  listenPhase: ListenPhase;
  onBack?: (() => void) | undefined;
  moreOpen: boolean;
  onMore: () => void;
  t: Translate;
}

/** The way out, the film with its time and state, and what is rarely needed (More). */
export function PlayerHead(p: Props) {
  const { timeMs, state, listenPhase, t } = p;
  const seconds = Math.floor(timeMs / 1000);
  return (
    <header className="player-head">
      {p.onBack && (
        <button
          type="button"
          className="round player-back"
          aria-label={t("player.leave")}
          onClick={p.onBack}
        >
          <Icon name="back" />
        </button>
      )}
      <div className="player-film">
        <h2 id="player-title">{p.title}</h2>
        <p className="clock">
          <span className="visually-hidden">{t("player.time")}: </span>
          <time dateTime={`PT${seconds}S`}>{formatClock(timeMs)}</time>
        </p>
        <p className="player-state" aria-live="polite">
          {state === "listening" && <span className="listening-dot" aria-hidden="true" />}
          {listenPhase !== "idle" ? t(`listen.phase.${listenPhase}`) : t(`player.state.${state}`)}
        </p>
      </div>
      <button
        type="button"
        className="round"
        aria-label={t("player.more")}
        aria-expanded={p.moreOpen}
        aria-controls="sheet-more"
        onClick={p.onMore}
      >
        <Icon name="more" />
      </button>
    </header>
  );
}
