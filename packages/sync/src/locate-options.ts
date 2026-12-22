import type { Cue } from "@lumiglot/core";
import { ALIGN_LIMITS } from "./align";
import { DEFAULT_LOCATE_OPTIONS, type LocateOptions } from "./engine-types";
import { DEFAULT_TEXT_WINDOWS } from "./text-windows";

/** Whisper reads at most 30 s at once. */
const MAX_TEXT_WINDOW_MS = 30_000;

type Optional =
  | "signal"
  | "policy"
  | "probe"
  | "rejected"
  | "rejectionRule"
  | "textWindows"
  | "textRule"
  | "agreement";
export type ResolvedLocate = Required<Omit<LocateOptions, Optional>> &
  Pick<LocateOptions, Optional>;

/** Longest listening budget (also keeps `setTimeout` far below its 2^31 ms limit). */
const MAX_BUDGET_MS = 3_600_000;

/** Defaults filled in and checked; throws `RangeError` on options `locate` cannot honour. */
export function resolveLocateOptions(cues: readonly Cue[], options: LocateOptions): ResolvedLocate {
  const lastEnd = cues.reduce((end, cue) => Math.max(end, cue.endMs), 0);
  const o = {
    ...DEFAULT_LOCATE_OPTIONS,
    searchFromMs: 0,
    searchToMs: lastEnd,
    ...options,
  };
  const range = o.searchToMs - o.searchFromMs;
  if (cues.length === 0) throw new RangeError("SyncEngine: no cues to align against");
  if (!(o.searchFromMs >= 0 && range >= 0 && range <= ALIGN_LIMITS.maxSearchMs))
    throw new RangeError("SyncEngine: search range must be ≥ 0, ascending and ≤ 6 h");
  if (!(o.budgetMs > 0 && o.budgetMs <= MAX_BUDGET_MS))
    throw new RangeError("SyncEngine: budgetMs must be > 0 and ≤ 1 h");
  const w = { ...DEFAULT_TEXT_WINDOWS, ...o.textWindows };
  if (!(w.minWindowMs > 0 && w.maxWindowMs >= w.minWindowMs && w.maxWindowMs <= MAX_TEXT_WINDOW_MS))
    throw new RangeError("SyncEngine: text windows must be > 0, ascending and ≤ 30 s");
  return o;
}
