import type { Profile } from "@lumiglot/core";
import { useEffect, useRef, useState } from "react";
import { studyDb } from "../data/db";
import type { ProfileChange, ProfilePatch } from "../data/profile";
import type { UiMode } from "./features";
import { uiStart } from "./mode-start";
import { hasOtherData } from "./stored-facts";

export interface UiState {
  /** null while the stored profile is still being read. */
  mode: UiMode | null;
  firstUse: boolean;
  showNotice: boolean;
  setMode: (mode: UiMode) => void;
  dismissNotice: () => void;
  finishFirstUse: (patch?: ProfilePatch) => void;
}

/** Decides the starting mode once the profile is read, and stores what it decided. */
export function useUiStart(
  profile: Profile,
  stored: boolean | null,
  update: (change: ProfileChange) => void,
): UiState {
  const [other, setOther] = useState<boolean | null>(null);
  const done = useRef(false);
  useEffect(() => {
    let live = true;
    hasOtherData(studyDb())
      .then((found) => live && setOther(found))
      .catch(() => live && setOther(false));
    return () => {
      live = false;
    };
  }, []);
  const ready = stored !== null && other !== null;
  const start = ready ? uiStart(profile, { hasProfile: stored, hasOtherData: other }) : null;
  useEffect(() => {
    if (!start?.persist || done.current) return;
    done.current = true;
    update({ ui: start.persist });
  }, [start?.persist, update]);
  const setUi = (ui: Profile["ui"], patch: ProfilePatch = {}) =>
    update((now) => ({ ...patch, ui: { ...now.ui, ...ui } }));
  return {
    mode: start?.mode ?? null,
    firstUse: start?.firstUse ?? false,
    showNotice: start?.showNotice ?? false,
    setMode: (mode) => setUi({ mode, modeNoticeSeen: true }),
    dismissNotice: () => setUi({ modeNoticeSeen: true }),
    finishFirstUse: (patch = {}) => setUi({ onboarded: true }, patch),
  };
}
