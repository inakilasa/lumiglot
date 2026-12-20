import type { NativeTrack } from "@lumiglot/core";

/**
 * Maps each primary cue id to its native-language text. A paired line spanning several cues
 * is shown under the first of them only; dangling ids and unmatched lines are ignored.
 */
export function nativeByCue(native: NativeTrack | undefined): ReadonlyMap<string, string> {
  const byCue = new Map<string, string>();
  for (const line of native?.lines ?? []) {
    const first = line.primaryIds[0];
    const text = line.native.join("\n").trim();
    if (first !== undefined && text !== "" && !byCue.has(first)) byCue.set(first, text);
  }
  return byCue;
}

export type NativeView = "text" | "blurred" | "hidden";

/** What the native line looks like: plain text, blurred (aria-hidden) or not rendered at all. */
export function nativeView(mode: "always" | "blur" | "hidden", revealed: boolean): NativeView {
  if (mode === "always" || revealed) return "text";
  return mode === "blur" ? "blurred" : "hidden";
}
