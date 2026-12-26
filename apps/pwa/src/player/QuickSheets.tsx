import type { Profile } from "@lumiglot/core";
import type { Translate } from "../i18n/i18n";
import { Icon } from "../ui/Icon";
import { Sheet, type SheetName } from "./Sheet";
import { SizeControls } from "./SizeControls";
import { TimingControls } from "./TimingSheet";

/** The main action: opens «Sync»; a dot instead of the icon while the phone listens. */
export function SyncButton(p: {
  open: boolean;
  listening: boolean;
  onToggle: () => void;
  t: Translate;
}) {
  return (
    <button
      type="button"
      className="primary sync-button"
      aria-expanded={p.open}
      aria-controls="sheet-sync"
      onClick={p.onToggle}
    >
      {p.listening ? <span className="listening-dot" aria-hidden="true" /> : <Icon name="listen" />}
      {p.t("player.sync")}
    </button>
  );
}

interface Props {
  sheet: SheetName | null;
  onClose: () => void;
  onNudge: (ms: number) => void;
  display: Profile["display"];
  onDisplay: (display: Profile["display"]) => void;
  t: Translate;
}

/** «Timing» and «Text size»: one small control each. */
export function QuickSheets({ sheet, onClose, onNudge, display, onDisplay, t }: Props) {
  return (
    <>
      <Sheet
        name="timing"
        open={sheet === "timing"}
        title={t("player.timing")}
        onClose={onClose}
        t={t}
      >
        <TimingControls onNudge={onNudge} t={t} />
      </Sheet>
      <Sheet name="size" open={sheet === "size"} title={t("player.size")} onClose={onClose} t={t}>
        <SizeControls display={display} onChange={onDisplay} t={t} />
      </Sheet>
    </>
  );
}
