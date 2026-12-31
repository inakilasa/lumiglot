import type { Translate } from "../i18n/i18n";

/** Before the first listening: what the microphone does and that audio never leaves the phone. Both modes. */
export function ListenNotice({
  onCancel,
  onAccept,
  t,
}: {
  onCancel: () => void;
  onAccept: () => void;
  t: Translate;
}) {
  return (
    <fieldset className="listen-notice">
      <legend>{t("listen.notice.title")}</legend>
      <p>{t("listen.notice.body")}</p>
      <div className="actions stay">
        <button type="button" onClick={onCancel}>
          {t("listen.notice.cancel")}
        </button>
        <button type="button" className="primary" onClick={onAccept}>
          {t("listen.notice.accept")}
        </button>
      </div>
    </fieldset>
  );
}
