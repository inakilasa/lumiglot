import type { Translate } from "../i18n/i18n";
import { useLinkService, useLinkSnapshot } from "./useLinkService";

/** Another tab of this device holds the link: say so and offer to take it (never automatic). */
export function UseHere({ t }: { t: Translate }) {
  const service = useLinkService();
  const snapshot = useLinkSnapshot(service);
  if (snapshot?.problem !== "other-tab") return null;
  return (
    <div className="link-note use-here">
      <p role="status">{t("link.status.other-tab")}</p>
      <button type="button" className="primary" onClick={() => void service?.takeOverTab()}>
        {t("link.useHere")}
      </button>
    </div>
  );
}
