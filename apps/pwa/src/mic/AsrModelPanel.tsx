import { useState } from "react";
import type { useAsrModel } from "../asr/useAsrModel";
import type { Translate } from "../i18n/i18n";
import { GpuUpgrade } from "./GpuUpgrade";

type Model = ReturnType<typeof useAsrModel>;

const megabytes = (bytes: number) => `${Math.round(bytes / 1_000_000)} MB`;

interface Props {
  model: Model;
  /** The model cannot be changed while the microphone session uses it. */
  busy: boolean;
  t: Translate;
}

/** Optional speech model: ask first (size, Wi-Fi), show progress, allow cancel and delete. */
export function AsrModelPanel({ model, busy, t }: Props) {
  const { state, totalBytes } = model;
  const [asking, setAsking] = useState(false);
  if (state.phase === "checking") return null;
  const size = megabytes(totalBytes);

  return (
    <section className="asr-model" aria-labelledby="asr-title">
      <h4 id="asr-title">{t("asr.title")}</h4>
      {state.phase === "downloading" ? (
        <>
          <progress value={state.done} max={state.total} aria-label={t("asr.progress")} />
          <p className="hint" role="status">
            {megabytes(state.done)} / {megabytes(state.total)}
          </p>
          <button type="button" onClick={model.cancel}>
            {t("asr.cancel")}
          </button>
        </>
      ) : state.phase === "ready" ? (
        <>
          <p className="hint">{t("asr.ready")}</p>
          <GpuUpgrade service={model.service} busy={busy} t={t} />
          <button type="button" disabled={busy} onClick={() => void model.remove()}>
            {t("asr.delete")}
          </button>
        </>
      ) : asking ? (
        <fieldset className="listen-notice">
          <legend>{t("asr.confirm.title")}</legend>
          <p>
            {t("asr.confirm.body")} <strong>{size}</strong>. {t("asr.confirm.wifi")}
          </p>
          <div className="actions">
            <button type="button" onClick={() => setAsking(false)}>
              {t("asr.confirm.cancel")}
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => {
                setAsking(false);
                void model.download();
              }}
            >
              {t("asr.confirm.accept")}
            </button>
          </div>
        </fieldset>
      ) : (
        <>
          <p className="hint">{t("asr.help")}</p>
          {state.phase === "error" && (
            <p className="listen-note" role="alert">
              {t(`asr.error.${state.error}`)}
            </p>
          )}
          <button type="button" disabled={busy} onClick={() => setAsking(true)}>
            {t("asr.download")} ({size})
          </button>
        </>
      )}
    </section>
  );
}
