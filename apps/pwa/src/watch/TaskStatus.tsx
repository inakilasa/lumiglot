import type { MessageKey, Translate } from "../i18n/i18n";
import { useUiMode } from "../ui-mode/UiModeContext";

/** Always-present live region: screen readers announce loading and errors. */
export function TaskStatus({
  busy,
  error,
  detail = null,
  t,
}: {
  busy: boolean;
  error: MessageKey | null;
  detail?: string | null;
  t: Translate;
}) {
  const { show } = useUiMode();
  return (
    <p role={error ? "alert" : "status"} className={error ? "feedback error" : "hint"}>
      {error ? t(error) : busy ? t("watch.loading") : ""}
      {error && detail && show("errorDetail") ? <small className="detail">{detail}</small> : null}
    </p>
  );
}
