import { formatClock, type StoredTrack } from "@lumiglot/core";
import type { Translate } from "../i18n/i18n";
import { SubtitleView } from "./SubtitleView";
import { SyncControls } from "./SyncControls";
import type { PlayerClock } from "./useClock";
import { useWakeLock } from "./useWakeLock";

const NUDGE_MS = 500;

export function PlayerScreen({
  track,
  clock,
  t,
}: {
  track: StoredTrack;
  clock: PlayerClock;
  t: Translate;
}) {
  useWakeLock(clock.running);
  const seconds = Math.floor(clock.timeMs / 1000);

  return (
    <section className="player" aria-labelledby="player-title">
      <h2 id="player-title">{track.title ?? t("player.title")}</h2>
      <p className="clock">
        <span className="visually-hidden">{t("player.time")}: </span>
        <time dateTime={`PT${seconds}S`}>{formatClock(clock.timeMs)}</time>
      </p>
      <SubtitleView
        key={track.id}
        cues={track.cues}
        lang={track.lang}
        timeMs={clock.timeMs}
        t={t}
      />
      <div className="actions">
        <button
          type="button"
          aria-label={t("player.subsLater")}
          title={t("player.subsLater")}
          onClick={() => clock.nudge(-NUDGE_MS)}
        >
          {t("player.earlier")}
        </button>
        <button type="button" className="primary" onClick={clock.toggle}>
          {t(clock.running ? "player.pause" : "player.play")}
        </button>
        <button
          type="button"
          aria-label={t("player.subsEarlier")}
          title={t("player.subsEarlier")}
          onClick={() => clock.nudge(NUDGE_MS)}
        >
          {t("player.later")}
        </button>
      </div>
      <SyncControls
        cues={track.cues}
        timeMs={clock.timeMs}
        t={t}
        onSync={clock.syncTo}
        onSeek={clock.seek}
      />
    </section>
  );
}
