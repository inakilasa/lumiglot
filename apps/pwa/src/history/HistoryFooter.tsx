import type { Translate } from "../i18n/i18n";
import { fill } from "./fill";

interface Props {
  t: Translate;
  total: number;
  visible: number;
  all: boolean;
  canClear: boolean;
  onToggleAll: () => void;
  onClear: () => void;
  /** Home: go to the full list instead of expanding in place. */
  onSeeAll?: () => void;
}

/** "Show all" / "See all" and "Clear the list". */
export function HistoryFooter({
  t,
  total,
  visible,
  all,
  canClear,
  onToggleAll,
  onClear,
  onSeeAll,
}: Props) {
  return (
    <>
      {total > visible && !onSeeAll && (
        <button type="button" onClick={onToggleAll} aria-expanded={all}>
          {all ? t("history.less") : fill(t("history.more"), { n: String(total) })}
        </button>
      )}
      {total > visible && onSeeAll && (
        <button type="button" onClick={onSeeAll}>
          {t("history.seeAll")}
        </button>
      )}
      {canClear && (
        <button type="button" className="quiet" onClick={onClear}>
          {t("history.clear")}
        </button>
      )}
    </>
  );
}
