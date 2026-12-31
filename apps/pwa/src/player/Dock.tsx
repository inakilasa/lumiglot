import type { Translate } from "../i18n/i18n";
import { Icon } from "../ui/Icon";
import type { SheetName } from "./Sheet";

interface Props {
  running: boolean;
  onToggleClock: () => void;
  /** The phone is listening to the film now. */
  listening: boolean;
  sheet: SheetName | null;
  onSheet: (name: SheetName) => void;
  t: Translate;
}

/** The three things done while watching: sync, pause, and how the subtitles look. */
export function Dock({ running, onToggleClock, listening, sheet, onSheet, t }: Props) {
  const opens = (name: SheetName) => ({
    type: "button" as const,
    "aria-expanded": sheet === name,
    "aria-controls": `sheet-${name}`,
    onClick: () => onSheet(name),
  });
  return (
    <div className="dock">
      <button {...opens("sync")}>
        {listening && <span className="listening-dot" aria-hidden="true" />}
        {t("player.sync")}
      </button>
      <button
        type="button"
        className="dock-play"
        aria-label={t(running ? "player.pause" : "player.play")}
        onClick={onToggleClock}
      >
        <Icon name={running ? "pause" : "play"} />
      </button>
      <button {...opens("view")}>{t("player.view")}</button>
    </div>
  );
}
