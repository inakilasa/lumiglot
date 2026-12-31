// The choice of three subtitle modes, as in the app: one track, the chosen one is light.
import { SUBTITLE_MODES } from "@lumiglot/nlp";
import type { translator } from "../shared/i18n";
import { patchSettings, type Settings, settingsSchema } from "../shared/settings";

/** Fills the group and saves each choice; returns how to show the stored one. */
export function bindModePicker(
  group: HTMLElement,
  t: ReturnType<typeof translator>,
): (mode: Settings["mode"]) => void {
  const inputs = SUBTITLE_MODES.map((value) => {
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "mode";
    input.value = value;
    input.addEventListener(
      "change",
      () => void patchSettings({ mode: settingsSchema.shape.mode.parse(value) }),
    );
    const label = document.createElement("label");
    label.append(input, t(`mode.${value}`));
    group.append(label);
    return input;
  });
  return (mode) => {
    for (const input of inputs) input.checked = input.value === mode;
  };
}
