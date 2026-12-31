import type { useAsrModel } from "../asr/useAsrModel";
import type { Translate } from "../i18n/i18n";
import { modelName } from "./asr-words";

interface Props {
  model: ReturnType<typeof useAsrModel>;
  /** No deleting while a session runs. */
  busy: boolean;
  t: Translate;
}

/**
 * A page probably died with this installed model in memory (iOS kills pages that use too much):
 * the app no longer picks it by itself (ADR-0008) and uses another model that fits, or the sound
 * pattern only. The user may try it again (then it is their choice) or delete it.
 */
/** The installed speech models that took the page down last time (not picked by themselves). */
export const crashedModels = (model: Props["model"]) =>
  model.choice?.candidates.filter((c) => c.skip === "crashed" && c.installed) ?? [];

export function CrashNote({ model, busy, t }: Props) {
  const crashed = crashedModels(model);
  return (
    <>
      {crashed.map((c) => (
        <div className="listen-note" role="alert" key={c.id}>
          <p>
            {t("listen.crash.model")} <strong>{modelName(t, c.id)}</strong>.
          </p>
          <div className="actions">
            <button type="button" disabled={busy} onClick={() => void model.retry(c.id)}>
              {t("listen.crash.retry")}
            </button>
            <button type="button" disabled={busy} onClick={() => void model.remove(c.id)}>
              {t("asr.delete")}
            </button>
          </div>
        </div>
      ))}
    </>
  );
}

/** Real windows showed the model could not keep up here: say so once, with the measured number. */
export function SlowNote({ model, t }: Omit<Props, "busy">) {
  const { slow } = model;
  if (!slow) return null;
  const chosen = model.choice?.reason === "manual" && model.choice.pick === slow.model;
  return (
    <div className="listen-note" role="alert">
      <p>
        <strong>{modelName(t, slow.model)}</strong> {t("asr.slow.note")} {slow.median}{" "}
        {t(chosen ? "asr.slow.unitManual" : "asr.slow.unit")}
      </p>
      <button type="button" onClick={model.dismissSlow}>
        {t("asr.slow.ok")}
      </button>
    </div>
  );
}
