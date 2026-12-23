import { type BackendChoice, describeChoice } from "./backend-choice";

export type AsrFacts = Readonly<Record<string, string | number>>;

const RECENT_WINDOWS = 20;

/** The last 20 window times, `ms` last. */
export const recentWindows = (windows: readonly number[], ms: number): number[] => [
  ...windows.slice(1 - RECENT_WINDOWS),
  ms,
];

const median = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? (sorted[mid] ?? 0) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
};

/** Diagnostics lines: model id, backend and why, load + warm-up time, time per window (last, median). */
export function asrFacts(
  model: string,
  choice: BackendChoice | undefined,
  loadFacts: AsrFacts,
  windows: readonly number[],
): AsrFacts {
  const last = windows.at(-1);
  const perWindow =
    last === undefined
      ? {}
      : {
          "asr.windowMs": `last ${Math.round(last)}, median ${Math.round(median(windows))} (${windows.length})`,
        };
  return {
    "asr.speechModel": model,
    ...(choice ? { "asr.backend": describeChoice(choice) } : {}),
    ...loadFacts,
    ...perWindow,
  };
}
