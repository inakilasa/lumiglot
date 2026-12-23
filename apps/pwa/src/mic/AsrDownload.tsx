import { useState } from "react";
import type { AsrState } from "../asr/asr-model-state";
import type { useAsrModel } from "../asr/useAsrModel";
import type { Translate } from "../i18n/i18n";

type Model = ReturnType<typeof useAsrModel>;

export const megabytes = (bytes: number) => `${Math.round(bytes / 1_000_000)} MB`;

interface Props {
  model: Model;
  /** Download progress or failure of the offered model, if any. */
  transfer: AsrState | null | undefined;
  /** Text of the download button (size appended). */
  label: string;
  busy: boolean;
  t: Translate;
}

/** The offered model's download: ask first (size, Wi-Fi), show progress, allow cancel. */
export function AsrDownload({ model, transfer, label, busy, t }: Props) {
  const [asking, setAsking] = useState(false);
  const size = megabytes(model.totalBytes);
  if (transfer?.phase === "downloading") {
    return (
      <>
        <progress value={transfer.done} max={transfer.total} aria-label={t("asr.progress")} />
        <p className="hint" role="status">
          {megabytes(transfer.done)} / {megabytes(transfer.total)}
        </p>
        <button type="button" onClick={model.cancel}>
          {t("asr.cancel")}
        </button>
      </>
    );
  }
  if (asking) {
    return (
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
    );
  }
  return (
    <>
      {transfer?.phase === "error" && (
        <p className="listen-note" role="alert">
          {t(`asr.error.${transfer.error}`)}
        </p>
      )}
      <button type="button" disabled={busy} onClick={() => setAsking(true)}>
        {label} ({size})
      </button>
    </>
  );
}
