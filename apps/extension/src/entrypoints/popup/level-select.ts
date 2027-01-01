// «My level»: that of the language of the film in the tab, as each language has its own.
import { CEFR_LEVELS } from "@lumiglot/core";
import type { translator } from "../../shared/i18n";
import {
  levelIn,
  levelKeyOf,
  patchSettings,
  readSettings,
  settingsSchema,
} from "../../shared/settings";

export interface LevelSelect {
  /** The film's language, once the page says it. */
  setLanguage(lang: string): void;
}

const LABELS = {
  level: "popup.level",
  levelFr: "options.levelFr",
  levelIt: "options.levelIt",
  levelEs: "options.levelEs",
} as const;

export function bindLevelSelect(
  select: HTMLSelectElement,
  label: HTMLElement,
  t: ReturnType<typeof translator>,
): LevelSelect {
  let shown = "";
  for (const value of CEFR_LEVELS) select.add(new Option(value, value));
  const setLanguage = (lang: string) => {
    const next = lang.split("-")[0] ?? "en";
    if (next === shown) return;
    shown = next;
    label.textContent = t(LABELS[levelKeyOf(next)]);
    void readSettings().then((settings) => {
      if (shown === next) select.value = levelIn(settings, next);
    });
  };
  setLanguage("en");
  select.addEventListener("change", () => {
    const level = settingsSchema.shape.level.parse(select.value);
    void patchSettings({ [levelKeyOf(shown)]: level });
  });
  return { setLanguage };
}
