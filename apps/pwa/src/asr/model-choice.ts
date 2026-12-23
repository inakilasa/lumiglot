import {
  ASR_MANIFEST,
  type AsrManifest,
  type AsrModelId,
  MOONSHINE_TINY,
  WHISPER_TINY,
} from "@lumiglot/sync";

/** What the listening panel uses and what it offers to download (never downloads by itself). */
export interface ModelChoice {
  /** The installed model a session uses, if any. */
  readonly use?: AsrModelId;
  /** The model to offer for this film when it is not installed (may differ from `use`). */
  readonly offer?: AsrModelId;
}

/**
 * Preference for a film language among the models that transcribe it: Moonshine tiny first for
 * English (half Whisper's peak memory, ~4× faster, better on our bench, ADR-0007), Whisper tiny for
 * every other language.
 */
const PREFERENCE: readonly AsrModelId[] = [MOONSHINE_TINY, WHISPER_TINY];

const primary = (tag: string) => (tag.split("-")[0] ?? "").toLowerCase();

/**
 * The one place that picks the speech model (ADR-0007; M7b-T10 replaces it with an estimate of
 * what fits the device). Simple and explicit: English film → Moonshine offered; other languages →
 * Whisper. An installed model that transcribes the language is used, so a Whisper downloaded
 * before keeps working on English films without a new download.
 */
export function chooseAsrModel(
  language: string,
  installed: readonly AsrModelId[],
  manifest: AsrManifest = ASR_MANIFEST,
): ModelChoice {
  const lang = primary(language);
  const fits = PREFERENCE.filter((id) => {
    const model = manifest.models.find((m) => m.id === id);
    return model !== undefined && (model.languages === "*" || model.languages.includes(lang));
  });
  const use = fits.find((id) => installed.includes(id));
  const best = fits[0];
  const offer = best !== undefined && !installed.includes(best) ? best : undefined;
  return { ...(use ? { use } : {}), ...(offer ? { offer } : {}) };
}
