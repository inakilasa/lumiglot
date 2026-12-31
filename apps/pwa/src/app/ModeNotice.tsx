import type { Translate } from "../i18n/i18n";

/** Once, for people who had data before the modes: why they see everything, and the way out. */
export function ModeNotice({
  onKeep,
  onSimple,
  t,
}: {
  onKeep: () => void;
  onSimple: () => void;
  t: Translate;
}) {
  return (
    <aside className="notice" aria-labelledby="mode-notice-title">
      <h3 id="mode-notice-title">{t("modeNotice.title")}</h3>
      <p>{t("modeNotice.body")}</p>
      <div className="actions">
        <button type="button" onClick={onKeep}>
          {t("modeNotice.keep")}
        </button>
        <button type="button" onClick={onSimple}>
          {t("modeNotice.simple")}
        </button>
      </div>
    </aside>
  );
}
