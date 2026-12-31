// The one place that decides which feature belongs to which interface mode (redesign, Dec 2026).
// Components never test the mode themselves: they ask `shows(feature, ...)` (see useUiMode).
//
// - "always":   shown in both modes (errors, privacy, pairing links).
// - "simple":   part of the simple mode, so also of the advanced one.
// - "advanced": only in the advanced mode, unless it is switched on now (`active`): then it is
//               shown in the simple mode too, so it can be seen and switched off.

export type UiMode = "simple" | "advanced";
type Placement = "always" | "simple" | "advanced";

export const FEATURE_MODES = {
  // Player: the subtitle and the essentials.
  subtitle: "simple",
  wordMeaning: "simple",
  saveWord: "simple",
  subtitleMode: "simple",
  syncListen: "simple",
  syncHearNow: "simple",
  pause: "simple",
  fineTiming: "simple",
  blackView: "simple",
  fontSize: "simple",
  // Player, "More" panel (secondary in both modes).
  changeSubtitles: "simple",
  recentLines: "simple",
  levelPicker: "simple",
  jumpToTime: "simple",
  highlightWords: "simple",
  difficulty: "simple",
  // Before and after the film.
  prepareWords: "simple",
  chapterQuiz: "simple",
  hearWord: "simple",
  // One tap from Watch, the film and Settings.
  linkedDevices: "simple",
  // Advanced only.
  speechModels: "advanced",
  syncDiagnostics: "advanced",
  batterySaver: "advanced",
  nativeLineOptions: "advanced",
  previousLine: "advanced",
  blindListening: "advanced",
  shadowing: "advanced",
  tvExport: "advanced",
  ankiExport: "advanced",
  jellyfin: "advanced",
  // The service and code behind an error; the plain message is always shown.
  errorDetail: "advanced",
  // Always: never hidden by a mode.
  micErrors: "always",
  micPrivacy: "always",
  pairingLinks: "always",
} as const satisfies Record<string, Placement>;

export type Feature = keyof typeof FEATURE_MODES;

export function placementOf(feature: Feature): Placement {
  return FEATURE_MODES[feature];
}

/** Whether `feature` is shown in `mode`; `active` = it is switched on right now. */
export function shows(feature: Feature, mode: UiMode, active = false): boolean {
  const placement = FEATURE_MODES[feature];
  return placement !== "advanced" || mode === "advanced" || active;
}

export const ADVANCED_FEATURES = (Object.keys(FEATURE_MODES) as Feature[]).filter(
  (feature) => FEATURE_MODES[feature] === "advanced",
);
