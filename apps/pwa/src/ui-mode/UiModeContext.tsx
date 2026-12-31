import { createContext, type ReactNode, useContext } from "react";
import { type Feature, shows, type UiMode } from "./features";

const UiModeContext = createContext<UiMode>("simple");

export function UiModeProvider({ mode, children }: { mode: UiMode; children: ReactNode }) {
  return <UiModeContext.Provider value={mode}>{children}</UiModeContext.Provider>;
}

/** The interface mode and the one test components use: `show("speechModels", isOnNow)`. */
export function useUiMode() {
  const mode = useContext(UiModeContext);
  return {
    mode,
    show: (feature: Feature, active = false) => shows(feature, mode, active),
  };
}
