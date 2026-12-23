import type { AsrModelId } from "@lumiglot/sync";
import type { AsrService } from "../asr/asr-types";
import { useGpuUpgrade } from "../asr/useGpuUpgrade";
import type { Translate } from "../i18n/i18n";

const megabytes = (bytes: number) => `${Math.round(bytes / 1_000_000)} MB`;

interface Props {
  service: AsrService | null;
  /** The model in use (WebGPU is offered for Whisper only). */
  model: AsrModelId;
  /** No change while the microphone session uses the model. */
  busy: boolean;
  t: Translate;
}

/** Optional WebGPU runtime for devices that hold the CPU-only one: offered, never automatic. */
export function GpuUpgrade({ service, model, busy, t }: Props) {
  const { state, download } = useGpuUpgrade(service, model);
  if (state.phase === "none") return null;
  if (state.phase === "done") return <p className="hint">{t("asr.gpu.done")}</p>;
  if (state.phase === "downloading") {
    return (
      <>
        <progress value={state.done} max={state.total} aria-label={t("asr.gpu.progress")} />
        <p className="hint" role="status">
          {megabytes(state.done)} / {megabytes(state.total)}
        </p>
      </>
    );
  }
  return (
    <>
      <p className="hint">{t("asr.gpu.offer")}</p>
      {state.phase === "failed" && (
        <p className="listen-note" role="alert">
          {t("asr.gpu.failed")}
        </p>
      )}
      <button type="button" disabled={busy} onClick={() => void download()}>
        {t("asr.gpu.download")}
        {state.bytes > 0 && ` (${megabytes(state.bytes)})`}
      </button>
    </>
  );
}
