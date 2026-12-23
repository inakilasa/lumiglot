import type { useAsrModel } from "../asr/useAsrModel";
import type { Translate } from "../i18n/i18n";
import { AsrManualChoice } from "./AsrManualChoice";
import { AsrNoModel, AsrOffer } from "./AsrOffer";
import { AsrOtherModels } from "./AsrOtherModels";
import { modelName } from "./asr-words";
import { SlowNote } from "./CrashNote";
import { GpuUpgrade } from "./GpuUpgrade";

type Model = ReturnType<typeof useAsrModel>;

interface Props {
  model: Model;
  /** The model cannot be changed while the microphone session uses it. */
  busy: boolean;
  t: Translate;
}

/**
 * Optional speech model for this film (ADR-0008): the app estimates what fits this device and
 * offers it with the reason, never downloading by itself. An installed model that fits is used;
 * the user can choose another one, or none, by hand.
 */
export function AsrModelPanel({ model, busy, t }: Props) {
  const { state, use } = model;
  if (state.phase === "checking") return null;

  return (
    <section className="asr-model" aria-labelledby="asr-title">
      <h4 id="asr-title">{t("asr.title")}</h4>
      <SlowNote model={model} t={t} />
      {use ? (
        <>
          <p className="hint">
            {t("asr.inUse")} <strong>{modelName(t, use)}</strong>. {t("asr.ready")}
          </p>
          <GpuUpgrade service={model.service} model={use} busy={busy} t={t} />
        </>
      ) : (
        state.phase !== "downloading" && <p className="hint">{t("asr.help")}</p>
      )}
      <AsrOffer model={model} busy={busy} t={t} />
      <AsrNoModel model={model} t={t} />
      {use && (
        <button
          type="button"
          disabled={busy || model.transfer?.phase === "downloading"}
          onClick={() => void model.remove(use)}
        >
          {t("asr.delete")}
        </button>
      )}
      <AsrOtherModels model={model} busy={busy} t={t} />
      <AsrManualChoice model={model} busy={busy} t={t} />
    </section>
  );
}
