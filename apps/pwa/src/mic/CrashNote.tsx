import type { useAsrModel } from "../asr/useAsrModel";
import type { Translate } from "../i18n/i18n";

interface Props {
  model: ReturnType<typeof useAsrModel>;
  /** No deleting while a session runs. */
  busy: boolean;
  t: Translate;
}

/**
 * The previous page died with the speech model in memory (iOS kills pages that use too much):
 * listening goes on with the sound pattern only until the user tries the model again or deletes it.
 */
export function CrashNote({ model, busy, t }: Props) {
  if (!model.crashed || model.state.phase !== "ready") return null;
  return (
    <div className="listen-note" role="alert">
      <p>{t("listen.crash.note")}</p>
      <div className="actions">
        <button type="button" onClick={model.retry}>
          {t("listen.crash.retry")}
        </button>
        <button type="button" disabled={busy} onClick={() => void model.remove()}>
          {t("asr.delete")}
        </button>
      </div>
    </div>
  );
}
