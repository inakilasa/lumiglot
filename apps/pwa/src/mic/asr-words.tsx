import {
  type AsrModelId,
  CITRINET_ES,
  CITRINET_FR,
  CITRINET_IT,
  MOONSHINE_TINY,
  WHISPER_TINY,
} from "@lumiglot/sync";
import type { Candidate } from "../asr/model-choice";
import type { Translate } from "../i18n/i18n";

export const megabytes = (bytes: number) => `${Math.round(bytes / 1_000_000)} MB`;

/** The one-language Citrinet models are named by their language. */
const NAMES = {
  [WHISPER_TINY]: "asr.name.whisper",
  [MOONSHINE_TINY]: "asr.name.moonshine",
  [CITRINET_FR]: "asr.name.citrinet.fr",
  [CITRINET_IT]: "asr.name.citrinet.it",
  [CITRINET_ES]: "asr.name.citrinet.es",
} as const satisfies Record<AsrModelId, string>;

export const modelName = (t: Translate, id: AsrModelId): string => t(NAMES[id]);

/** Memory and speed of one model in plain words (an estimate; see `EstimateNote`). */
export function FitLines({ candidate, t }: { candidate: Candidate; t: Translate }) {
  return (
    <>
      <p className="hint">{t(`asr.fit.memory.${candidate.memory}`)}</p>
      <p className="hint">{t(`asr.fit.speed.${candidate.speed}`)}</p>
    </>
  );
}

/** Why the app will not pick `candidate` by itself (nothing when it would). */
export function SkipLine({ candidate, t }: { candidate: Candidate; t: Translate }) {
  if (!candidate.skip) return null;
  return (
    <p className="hint">
      {modelName(t, candidate.id)} {t("asr.why.notChosen")} {t(`asr.skip.${candidate.skip}`)}
    </p>
  );
}

/** Never invented precision: the estimate says it is one, and why memory is assumed when it is. */
export function EstimateNote({ memoryKnown, t }: { memoryKnown: boolean; t: Translate }) {
  return (
    <p className="hint asr-estimate">
      {t("asr.fit.estimate")} {memoryKnown ? "" : t("asr.fit.noMemoryInfo")}
    </p>
  );
}
