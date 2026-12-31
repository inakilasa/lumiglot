// Which mode a person starts in, and whether to show the first use and the one-time notice.
import type { Profile } from "@lumiglot/core";
import type { UiMode } from "./features";

export interface StoredFacts {
  /** A profile record exists in the study database. */
  hasProfile: boolean;
  /** Anything else was kept before: saved words, history, subtitle tracks, statistics. */
  hasOtherData: boolean;
}

export type UiPrefs = NonNullable<Profile["ui"]>;

export interface UiStart {
  mode: UiMode;
  /** Show once: "you start in advanced because you already had data". */
  showNotice: boolean;
  /** Show the first use (languages, level, film). */
  firstUse: boolean;
  /** What to store now so the decision is not made again (undefined: nothing to store). */
  persist?: UiPrefs;
}

/** People with data from before the modes start in advanced (told once); new people in simple. */
export function uiStart(profile: Profile, facts: StoredFacts): UiStart {
  const ui = profile.ui;
  if (ui?.mode) {
    return {
      mode: ui.mode,
      showNotice: ui.modeNoticeSeen === false,
      firstUse: ui.onboarded !== true,
    };
  }
  if (facts.hasProfile || facts.hasOtherData) {
    const persist: UiPrefs = { mode: "advanced", modeNoticeSeen: false, onboarded: true };
    return { mode: "advanced", showNotice: true, firstUse: false, persist };
  }
  return {
    mode: "simple",
    showNotice: false,
    firstUse: true,
    persist: { mode: "simple", onboarded: false },
  };
}
