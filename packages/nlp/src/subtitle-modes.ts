// Subtitle modes (M7c-T1): what a cue shows next to the original line, for every surface (phone
// PWA, extension, exported tracks). Pure: no DOM, no network; the surface feeds in what it has.
//
//   original   the original line only
//   native     + the line in the learner's language, at the same time
//   hardWords  + only the words probably above the learner's level, with their translation
//
// The original line is never part of the choice: no mode, notice or missing data removes it.

export const SUBTITLE_MODES = ["original", "native", "hardWords"] as const;
export type SubtitleMode = (typeof SUBTITLE_MODES)[number];

/** Which extra layers sit under the original line. */
export interface ModeLayers {
  nativeLine: boolean;
  wordGlosses: boolean;
}

/** Settings from before the modes existed (M6-T2, M7b-T1): they decide the layers when no mode is stored. */
export interface LegacyDisplay {
  nativeLineOff: boolean;
  highlight: boolean;
}

/**
 * Layers for a stored mode. With no stored mode the settings keep what they did before the modes
 * existed: the native line unless switched off, and the glossary strip while highlighting is on.
 */
export function modeLayers(mode: SubtitleMode | undefined, legacy: LegacyDisplay): ModeLayers {
  if (mode === undefined) {
    return { nativeLine: !legacy.nativeLineOff, wordGlosses: legacy.highlight };
  }
  return { nativeLine: mode === "native", wordGlosses: mode === "hardWords" };
}

/** The mode a picker shows as chosen: the stored one, or the closest to the legacy layers. */
export function effectiveMode(
  mode: SubtitleMode | undefined,
  legacy: LegacyDisplay,
  hasNativeTrack: boolean,
): SubtitleMode {
  if (mode !== undefined) return mode;
  const layers = modeLayers(undefined, legacy);
  if (layers.nativeLine && hasNativeTrack) return "native";
  return layers.wordGlosses ? "hardWords" : "original";
}

const baseLang = (lang: string) => lang.split("-")[0]?.toLowerCase() ?? "";

/** Language the offline dictionary of `studyLang` explains in: Spanish itself is explained in English. */
export const glossLangOf = (studyLang: string): string =>
  baseLang(studyLang) === "es" ? "en" : "es";

/** Whether the learner reads the language that dictionary explains in. */
export const readsGlosses = (learnerLang: string, studyLang: string): boolean =>
  baseLang(learnerLang) === glossLangOf(studyLang);

export type DictionaryStatus = "loading" | "ready" | "unavailable" | "failed";

export interface ModeContext {
  hasNativeTrack: boolean;
  dictionary: DictionaryStatus;
  learnerLang: string;
  /** Language of the film. */
  studyLang: string;
}

/** Why a mode cannot do what it says, so the surface can say it. `null` = nothing missing. */
export type ModeNotice =
  | "noNativeTrack"
  | "noDictionary"
  | "dictionaryFailed"
  | "dictionaryLoading"
  | "glossLangDiffers"
  | null;

/** What is missing for `layers` to work. The original line is shown regardless of the notice. */
export function modeNotice(layers: ModeLayers, context: ModeContext): ModeNotice {
  if (layers.nativeLine && !context.hasNativeTrack) return "noNativeTrack";
  if (!layers.wordGlosses) return null;
  if (context.dictionary === "unavailable") return "noDictionary";
  if (context.dictionary === "failed") return "dictionaryFailed";
  if (context.dictionary === "loading") return "dictionaryLoading";
  if (!readsGlosses(context.learnerLang, context.studyLang)) return "glossLangDiffers";
  return null;
}
