import { asrModel } from "@lumiglot/sync";
import type { useAsrModel } from "../asr/useAsrModel";
import type { Translate } from "../i18n/i18n";
import { AsrDownload } from "./AsrDownload";
import { AsrOtherModels } from "./AsrOtherModels";
import { GpuUpgrade } from "./GpuUpgrade";

type Model = ReturnType<typeof useAsrModel>;

interface Props {
  model: Model;
  /** The model cannot be changed while the microphone session uses it. */
  busy: boolean;
  t: Translate;
}

/**
 * Optional speech model for this film (ADR-0007): Moonshine offered for English films, Whisper
 * for other languages. An installed model is used; a better one for this film is offered beside
 * it, never downloaded without a tap.
 */
export function AsrModelPanel({ model, busy, t }: Props) {
  const { state, use, offer } = model;
  if (state.phase === "checking") return null;

  return (
    <section className="asr-model" aria-labelledby="asr-title">
      <h4 id="asr-title">{t("asr.title")}</h4>
      {use ? (
        <>
          <p className="hint">
            {t("asr.ready")} {t(`asr.model.${asrModel(use).family}`)}
          </p>
          <GpuUpgrade service={model.service} model={use} busy={busy} t={t} />
          {offer && (
            <>
              <p className="hint">{t("asr.lighter.offer")}</p>
              <AsrDownload
                model={model}
                transfer={model.transfer}
                label={t("asr.lighter.download")}
                busy={busy}
                t={t}
              />
            </>
          )}
          <button
            type="button"
            disabled={busy || model.transfer?.phase === "downloading"}
            onClick={() => void model.remove()}
          >
            {t("asr.delete")}
          </button>
        </>
      ) : (
        <>
          {state.phase !== "downloading" && <p className="hint">{t("asr.help")}</p>}
          {offer && <p className="hint">{t(`asr.model.${offer.family}`)}</p>}
          <AsrDownload
            model={model}
            transfer={model.transfer}
            label={t("asr.download")}
            busy={busy}
            t={t}
          />
        </>
      )}
      <AsrOtherModels model={model} busy={busy} t={t} />
    </section>
  );
}
