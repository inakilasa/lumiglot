import { fill } from "../history/fill";
import type { Translate } from "../i18n/i18n";
import { BetaTag } from "../ui/BetaTag";

/** What the subtitle view needs to run blind (M9-T2). */
export interface BlindView {
  /** Index of the line asked for, or null while covered. */
  revealed: number | null;
  /** There is a line to ask for (the first one has started). */
  canReveal: boolean;
  onReveal: () => void;
  onHide: () => void;
}

/** The covered line: a quiet button of the line's size, so nothing moves when it is asked for. */
export function BlindPlaceholder({ blind, t }: { blind: BlindView; t: Translate }) {
  return (
    <button
      type="button"
      className="blind-placeholder current-line"
      disabled={!blind.canReveal}
      onClick={blind.onReveal}
      aria-label={t("blind.show")}
    >
      <span aria-hidden="true">· · ·</span>
    </button>
  );
}

export function BlindHide({ onHide, t }: { onHide: () => void; t: Translate }) {
  return (
    <button type="button" className="blind-hide" onClick={onHide}>
      {t("blind.hide")}
    </button>
  );
}

interface SwitchProps {
  on: boolean;
  onChange: (on: boolean) => void;
  counts: { passed: number; asked: number };
  /** A linked screen keeps showing the subtitles: said here, not hidden. */
  linked: boolean;
  /** Same action as the dots in the subtitle view, for those who cannot or do not want to find them. */
  view: BlindView;
  t: Translate;
}

/** The switch, the honest count of this film session, and the one thing it cannot do. */
export function BlindSwitch({ on, onChange, counts, linked, view, t }: SwitchProps) {
  return (
    <div className="blind-switch">
      <label className="listen-saver">
        <input type="checkbox" checked={on} onChange={(event) => onChange(event.target.checked)} />
        <span>
          {t("blind.switch")} <BetaTag t={t} />
        </span>
      </label>
      <p className="hint">{t("blind.hint")}</p>
      {on && (
        <button
          type="button"
          className="blind-toggle"
          disabled={view.revealed === null && !view.canReveal}
          onClick={view.revealed === null ? view.onReveal : view.onHide}
        >
          {t(view.revealed === null ? "blind.controlShow" : "blind.controlHide")}
        </button>
      )}
      {on && linked && <p className="hint">{t("blind.linked")}</p>}
      {counts.passed > 0 && (
        <p className="hint blind-count">
          {fill(t("blind.count"), { asked: String(counts.asked), passed: String(counts.passed) })}
        </p>
      )}
    </div>
  );
}
