import { useSyncExternalStore } from "react";
import type { Translate } from "../i18n/i18n";
import { applyUpdate, onUpdateReady, updateReady } from "./app-update";

/** Home only: a new version is downloaded; one tap reloads into it. */
export function UpdateNotice({ t }: { t: Translate }) {
  const ready = useSyncExternalStore(onUpdateReady, updateReady);
  if (!ready) return null;
  return (
    <aside className="notice film-banner" aria-label={t("update.title")}>
      <p role="status">{t("update.ready")}</p>
      <button type="button" onClick={applyUpdate}>
        {t("update.apply")}
      </button>
    </aside>
  );
}
