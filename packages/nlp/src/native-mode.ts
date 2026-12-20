// Auto-progression (M6-T3): how much of the native-language line to show for a learner's level.
import type { CefrLevel } from "./frequency";
import { isAboveLevelByLemma } from "./level";
import type { LanguagePack } from "./pack";

export type AutoNativeMode = "always" | "blur" | "hidden";

// The wording of display.native.autoWhy (en.json, es.json) states this table: change both together.
const BY_LEVEL: Readonly<Record<CefrLevel, AutoNativeMode>> = {
  A1: "always",
  A2: "always",
  B1: "blur",
  B2: "blur",
  C1: "hidden",
  C2: "hidden",
};

const STRICTER: Readonly<Record<AutoNativeMode, AutoNativeMode>> = {
  always: "blur",
  blur: "hidden",
  hidden: "hidden",
};

/**
 * The native line's mode for a learner at `level`: always shown up to A2, blurred at B1–B2,
 * hidden from C1. When the line is known to hold no word above the level (`hasHardWords`
 * false) it is one step stricter, since the learner should follow it without help.
 * `undefined` (not computed, e.g. no frequency list yet) uses the level's mode alone.
 */
export function autoNativeMode(level: CefrLevel, hasHardWords?: boolean): AutoNativeMode {
  const base = BY_LEVEL[level];
  return hasHardWords === false ? STRICTER[base] : base;
}

/** Whether any word of `text` is above `level` (capitalised words, mostly names, are skipped as for highlighting, so a line whose only hard word is capitalised counts as having none). */
export function lineHasHardWords(text: string, pack: LanguagePack, level: CefrLevel): boolean {
  return pack.tokenize(text).some((token) => isAboveLevelByLemma(token.text, pack, level));
}
