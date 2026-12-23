import type { AsrState } from "../asr/asr-model-state";
import type { useAsrModel } from "../asr/useAsrModel";
import type { Translate } from "../i18n/i18n";
import { megabytes } from "./asr-words";

type Model = ReturnType<typeof useAsrModel>;

interface Props {
  model: Model;
  /** Download progress or failure of the offered model, if any. */
  transfer: AsrState | null | undefined;
  busy: boolean;
  t: Translate;
}

/**
 * The offered model's download: one tap (the offer card above says which model, its size, the
 * fit and why), then progress with cancel. Nothing downloads without that tap.
 */
export function AsrDownload({ model, transfer, busy, t }: Props) {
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
  return (
    <>
      {transfer?.phase === "error" && (
        <p className="listen-note" role="alert">
          {t(`asr.error.${transfer.error}`)}
        </p>
      )}
      <button
        type="button"
        className="primary"
        disabled={busy}
        onClick={() => void model.download()}
      >
        {t("asr.download")} ({megabytes(model.totalBytes)})
      </button>
    </>
  );
}
