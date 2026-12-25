import type { useAsrModel } from "../asr/useAsrModel";
import type { Translate } from "../i18n/i18n";
import { AsrOffer } from "../mic/AsrOffer";
import type { useModelVoice } from "./useModelVoice";

interface VoiceProps {
  line: string;
  voice: ReturnType<typeof useModelVoice>;
  t: Translate;
}

/** The system voice as a model of the line: local voices only, labelled as synthetic. */
export function ModelVoice({ line, voice, t }: VoiceProps) {
  if (voice.choice.kind === "remote-only")
    return <p className="hint">{t("shadow.voice.remote")}</p>;
  if (voice.choice.kind === "none") return <p className="hint">{t("shadow.voice.none")}</p>;
  return (
    <div className="shadow-voice">
      <button type="button" onClick={voice.speaking ? voice.stop : () => voice.speak(line)}>
        {t(voice.speaking ? "shadow.voice.stop" : "shadow.voice.play")}
      </button>
      <p className="hint">{t("shadow.voice.label")}</p>
    </div>
  );
}

/**
 * Without a downloaded model there is no comparison: the download is offered (never automatic)
 * or, when no model fits this language and device, that is said plainly.
 */
export function ShadowModelNote({
  model,
  t,
}: {
  model: ReturnType<typeof useAsrModel>;
  t: Translate;
}) {
  if (model.use || model.state.phase === "checking") return null;
  if (model.offer) {
    return (
      <details className="shadow-model">
        <summary>{t("shadow.model.offer")}</summary>
        <AsrOffer model={model} busy={false} t={t} />
      </details>
    );
  }
  return <p className="listen-note">{t("shadow.model.none")}</p>;
}
