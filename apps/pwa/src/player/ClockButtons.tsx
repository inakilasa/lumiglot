import type { Translate } from "../i18n/i18n";

const NUDGE_MS = 500;

interface Props {
  running: boolean;
  /** Shift the subtitles by `deltaMs` (negative: later). */
  onNudge: (deltaMs: number) => void;
  onToggle: () => void;
  t: Translate;
}

/** Manual clock controls: subtitles earlier/later by half a second, play/pause. */
export function ClockButtons({ running, onNudge, onToggle, t }: Props) {
  return (
    <div className="actions">
      <button
        type="button"
        aria-label={t("player.subsLater")}
        title={t("player.subsLater")}
        onClick={() => onNudge(-NUDGE_MS)}
      >
        {t("player.earlier")}
      </button>
      <button type="button" className="primary" onClick={onToggle}>
        {t(running ? "player.pause" : "player.play")}
      </button>
      <button
        type="button"
        aria-label={t("player.subsEarlier")}
        title={t("player.subsEarlier")}
        onClick={() => onNudge(NUDGE_MS)}
      >
        {t("player.later")}
      </button>
    </div>
  );
}
