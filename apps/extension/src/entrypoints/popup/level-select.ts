// «My level»: that of the language of the film in the tab, as each language has its own.
import { CEFR_LEVELS } from "@lumiglot/core";
import type { translator } from "../../shared/i18n";
import { levelIn, patchSettings, readSettings, settingsSchema } from "../../shared/settings";

export interface LevelSelect {
  /** The film's language, once the page says it. */
  setLanguage(lang: string): void;
}

export function bindLevelSelect(
  select: HTMLSelectElement,
  label: HTMLElement,
  t: ReturnType<typeof translator>,
): LevelSelect {
  let shown = "";
  for (const value of CEFR_LEVELS) select.add(new Option(value, value));
  const setLanguage = (lang: string) => {
    const next = lang.split("-")[0] === "fr" ? "fr" : "en";
    if (next === shown) return;
    shown = next;
    label.textContent = t(next === "fr" ? "options.levelFr" : "popup.level");
    void readSettings().then((settings) => {
      if (shown === next) select.value = levelIn(settings, next);
    });
  };
  setLanguage("en");
  select.addEventListener("change", () => {
    const level = settingsSchema.shape.level.parse(select.value);
    void patchSettings(shown === "fr" ? { levelFr: level } : { level });
  });
  return { setLanguage };
}
