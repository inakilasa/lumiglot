import type { Translate } from "../i18n/i18n";

const NUDGE_MS = 500;

/** Fine timing: the subtitles half a second earlier or later. */
export function TimingControls({
  onNudge,
  t,
}: {
  onNudge: (deltaMs: number) => void;
  t: Translate;
}) {
  return (
    <>
      <p className="hint">{t("player.timingHelp")}</p>
      <div className="nudge-row">
        <button type="button" aria-label={t("player.subsLater")} onClick={() => onNudge(-NUDGE_MS)}>
          <span aria-hidden="true">{t("player.earlier")}</span>
          <span className="hint" aria-hidden="true">
            {t("player.laterShort")}
          </span>
        </button>
        <button
          type="button"
          aria-label={t("player.subsEarlier")}
          onClick={() => onNudge(NUDGE_MS)}
        >
          <span aria-hidden="true">{t("player.later")}</span>
          <span className="hint" aria-hidden="true">
            {t("player.earlierShort")}
          </span>
        </button>
      </div>
    </>
  );
}
