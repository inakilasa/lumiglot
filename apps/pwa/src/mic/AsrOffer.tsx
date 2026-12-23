import { asrModel } from "@lumiglot/sync";
import { memoryKnown } from "../asr/fit/estimate";
import type { useAsrModel } from "../asr/useAsrModel";
import type { Translate } from "../i18n/i18n";
import { AsrDownload } from "./AsrDownload";
import { EstimateNote, FitLines, megabytes, modelName, SkipLine } from "./asr-words";

interface Props {
  model: ReturnType<typeof useAsrModel>;
  busy: boolean;
  t: Translate;
}

/**
 * The model the app picked for this film and device, before any download: which one, its size,
 * the expected fit and speed in plain words, and why (ADR-0008). One tap downloads it.
 */
export function AsrOffer({ model, busy, t }: Props) {
  const { offer, choice, device } = model;
  const picked = choice?.candidates.find((c) => c.id === offer?.id);
  if (!offer || !choice || !picked || !device) return null;
  const title =
    choice.reason === "manual"
      ? "asr.offer.manual"
      : model.use
        ? "asr.offer.better"
        : "asr.offer.title";
  const skipped = choice.candidates.slice(0, choice.candidates.indexOf(picked));
  return (
    <div className="listen-notice asr-offer">
      <p>
        {t(title)} <strong>{modelName(t, offer.id)}</strong>
      </p>
      <p className="hint">
        {t("asr.offer.size")} {megabytes(offer.bytes)}. {t("asr.offer.wifi")}
      </p>
      <FitLines candidate={picked} t={t} />
      {choice.reason === "manual" ? (
        <SkipLine candidate={picked} t={t} />
      ) : (
        <>
          {choice.reason === "best" && (
            <p className="hint">{t(`asr.why.best.${asrModel(offer.id).family}`)}</p>
          )}
          {skipped.map((c) => (
            <SkipLine key={c.id} candidate={c} t={t} />
          ))}
        </>
      )}
      <EstimateNote memoryKnown={memoryKnown(device)} t={t} />
      <AsrDownload model={model} transfer={model.transfer} busy={busy} t={t} />
    </div>
  );
}

/** No model is picked: sound pattern only, said plainly with the reason. */
export function AsrNoModel({ model, t }: Omit<Props, "busy">) {
  const { choice } = model;
  if (!choice || choice.pick || model.use) return null;
  const manual = choice.reason === "manual-none";
  const onlyBlocked = choice.candidates.every((c) => c.skip === "apple-whisper");
  return (
    <div className="listen-notice asr-none">
      <p>
        <strong>{t("asr.none.title")}</strong>
      </p>
      {manual && <p className="hint">{t("asr.none.manual")}</p>}
      {!manual && onlyBlocked && <p className="hint">{t("asr.none.language")}</p>}
      {!manual && choice.candidates.map((c) => <SkipLine key={c.id} candidate={c} t={t} />)}
      <p className="hint">{t("asr.none.body")}</p>
      {!manual && choice.candidates.length > 0 && (
        <EstimateNote memoryKnown={!!model.device && memoryKnown(model.device)} t={t} />
      )}
    </div>
  );
}
