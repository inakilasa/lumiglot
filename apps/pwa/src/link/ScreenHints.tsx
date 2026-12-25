import type { Translate } from "../i18n/i18n";

/** What a subtitle screen keeps and does: saving here or on the phone, memory only, stay in front. */
export function ScreenHints({ canSave, t }: { canSave: boolean; t: Translate }) {
  return (
    <>
      <p className="hint">{t(canSave ? "link.screen.saveHere" : "link.screen.lookupOnly")}</p>
      <p className="hint">{t("link.screen.memory")}</p>
      <p className="hint">{t("link.screen.keepOpen")}</p>
    </>
  );
}
