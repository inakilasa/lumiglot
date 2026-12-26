import type { Translate } from "../i18n/i18n";
import { Icon, type IconName } from "../ui/Icon";
import type { SheetName } from "./Sheet";

interface Props {
  running: boolean;
  onToggleClock: () => void;
  focus: boolean;
  onToggleFocus: () => void;
  sheet: SheetName | null;
  onSheet: (name: SheetName) => void;
  t: Translate;
}

function SheetButton({
  name,
  icon,
  label,
  sheet,
  onSheet,
}: {
  name: SheetName;
  icon: IconName;
  label: string;
  sheet: SheetName | null;
  onSheet: (name: SheetName) => void;
}) {
  return (
    <button
      type="button"
      aria-expanded={sheet === name}
      aria-controls={`sheet-${name}`}
      onClick={() => onSheet(name)}
    >
      <Icon name={icon} />
      {label}
    </button>
  );
}

/** Pause, fine timing, black view, text size and More: one row at the thumb. */
export function QuickRow({
  running,
  onToggleClock,
  focus,
  onToggleFocus,
  sheet,
  onSheet,
  t,
}: Props) {
  return (
    <div className="quick-row">
      <button type="button" onClick={onToggleClock}>
        <Icon name={running ? "pause" : "play"} />
        {t(running ? "player.pause" : "player.play")}
      </button>
      <SheetButton
        name="timing"
        icon="nudge"
        label={t("player.timing")}
        sheet={sheet}
        onSheet={onSheet}
      />
      <button type="button" onClick={onToggleFocus}>
        <Icon name="black" />
        {t(focus ? "player.focusLeave" : "player.focusEnter")}
      </button>
      <SheetButton
        name="size"
        icon="textSize"
        label={t("player.size")}
        sheet={sheet}
        onSheet={onSheet}
      />
      <SheetButton
        name="more"
        icon="more"
        label={t("player.more")}
        sheet={sheet}
        onSheet={onSheet}
      />
    </div>
  );
}
