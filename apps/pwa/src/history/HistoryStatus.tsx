import type { HistoryEntry } from "@lumiglot/core";
import type { Translate } from "../i18n/i18n";
import { fill } from "./fill";

/** What was removed and the way back; a live region, so screen readers announce it. */
export function HistoryStatus({
  removed,
  t,
  onUndo,
}: {
  removed: HistoryEntry | null;
  t: Translate;
  onUndo: () => void;
}) {
  return (
    <p role="status" className="hint history-status">
      {removed ? fill(t("history.removed"), { title: removed.title }) : ""}
      {removed && (
        <button type="button" onClick={onUndo}>
          {t("history.undo")}
        </button>
      )}
    </p>
  );
}
