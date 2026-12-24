import type { Translate } from "../i18n/i18n";
import { fill } from "./fill";
import { formatPosition } from "./when";

/** A saved position exists: continue from it or start from the beginning. */
export function PositionChoice({
  t,
  position,
  onContinue,
  onStart,
}: {
  t: Translate;
  position: number;
  onContinue: () => void;
  onStart: () => void;
}) {
  return (
    <div className="history-choice">
      <button type="button" onClick={onContinue}>
        {fill(t("history.resumeFrom"), { time: formatPosition(position) })}
      </button>
      <button type="button" onClick={onStart}>
        {t("history.fromStart")}
      </button>
    </div>
  );
}
