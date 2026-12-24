import type { Translate } from "../i18n/i18n";

/** Asks before clearing the list, and says what stays. */
export function ClearConfirm({
  t,
  onYes,
  onNo,
}: {
  t: Translate;
  onYes: () => void;
  onNo: () => void;
}) {
  return (
    <div role="alertdialog" aria-label={t("history.clear")} className="history-confirm">
      <p>{t("history.clearAsk")}</p>
      <button type="button" onClick={onYes}>
        {t("history.clearYes")}
      </button>
      <button type="button" onClick={onNo}>
        {t("history.clearNo")}
      </button>
    </div>
  );
}
