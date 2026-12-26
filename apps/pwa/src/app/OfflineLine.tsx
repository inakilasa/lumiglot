import type { Translate } from "../i18n/i18n";
import { Icon } from "../ui/Icon";

/** Said once at the top while there is no network; the film and saved words keep working. */
export function OfflineLine({ t }: { t: Translate }) {
  return (
    <p className="offline-line" role="status">
      <Icon name="offline" />
      {t("app.offline")}
    </p>
  );
}
