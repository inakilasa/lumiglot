import type { AsrFacts } from "../asr-facts";
import type { ModelChoice } from "../model-choice";
import type { DeviceFacts } from "./estimate";
import type { SpeedVerdict } from "./speed-check";

/** Free storage in wide steps only (the report must not carry a precise, identifying number). */
export function storageBucket(bytes: number | undefined): string {
  if (bytes === undefined) return "?";
  const gb = bytes / 1e9;
  if (gb < 0.5) return "< 0.5 GB";
  if (gb < 2) return "0.5–2 GB";
  if (gb < 10) return "2–10 GB";
  return "> 10 GB";
}

/** Cores in ranges (a precise count adds to a fingerprint). */
export function coresBucket(cores: number | undefined): string {
  if (cores === undefined) return "?";
  return cores <= 2 ? "≤ 2" : cores <= 4 ? "3–4" : cores <= 8 ? "5–8" : "> 8";
}

/** CPU slowdown rounded to steps of 0.5 (×1, ×1.5, ×2 …). */
export const slowdownStep = (value: number) => `×${Math.max(0.5, Math.round(value * 2) / 2)}`;

/**
 * Diagnostics lines for the choice (coarse values only, no new identifier; the report never
 * leaves the device unless the user copies it).
 */
export function fitFacts(
  device: DeviceFacts,
  cpuSlowdown: number,
  choice: ModelChoice,
  measured?: SpeedVerdict,
): AsrFacts {
  const inputs = [
    device.platform,
    `memory ${device.memoryGb ?? "?"} GB`,
    `cores ${coresBucket(device.cores)}`,
    `free ${storageBucket(device.freeBytes)}`,
    `cpu ${device.sliceMs === undefined ? "?" : slowdownStep(cpuSlowdown)}`,
  ].join(", ");
  const estimate = choice.candidates
    .map((c) => `${c.id}: ${c.memory}, ${c.speed} ${c.ratio}${c.skip ? `, skip ${c.skip}` : ""}`)
    .join("; ");
  const picked = choice.candidates.find((c) => c.id === choice.use);
  return {
    "asr.fit.inputs": inputs,
    "asr.fit.choice": `${choice.pick ?? "none"} (${choice.reason}), using ${choice.use ?? "none"}`,
    "asr.fit.estimate": estimate || "no model for this language",
    ...(measured
      ? {
          "asr.fit.measured": `${measured.median} over ${measured.windows} windows (estimate ${picked?.ratio ?? "?"})${measured.tooSlow ? ", too slow" : ""}`,
        }
      : {}),
  };
}
