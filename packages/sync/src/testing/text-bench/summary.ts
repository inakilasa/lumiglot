import { WRONG_LOCK_MS } from "../bench";
import type { CaseTrial } from "./bench";

/** A lock more than this far off is another moment of the film, not an imprecise one. */
export const WRONG_SCENE_MS = 5_000;

const quantile = (sorted: number[], q: number) =>
  sorted.length ? (sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? NaN) : NaN;

/** One table row: undecided trials count as "never" (∞) in the heard-until-lock quantiles. */
export function summarize(trials: readonly CaseTrial[]) {
  const heard = trials
    .map((t) => (t.result.kind === "locked" ? t.result.heardMs : Number.POSITIVE_INFINITY))
    .sort((a, b) => a - b);
  const locked = trials.filter((t) => t.errorMs !== undefined);
  const errors = locked.map((t) => Math.abs(t.errorMs ?? 0)).sort((a, b) => a - b);
  const s = (ms: number) => (Number.isFinite(ms) ? Math.round(ms / 100) / 10 : "never");
  return {
    trials: trials.length,
    locks: locked.length,
    viaText: locked.filter((t) => t.result.kind === "locked" && t.result.via === "asr").length,
    wrong: errors.filter((e) => e > WRONG_LOCK_MS).length,
    wrongScene: errors.filter((e) => e > WRONG_SCENE_MS).length,
    undecided: trials.length - locked.length,
    medianHeardS: s(quantile(heard, 0.5)),
    p90HeardS: s(quantile(heard, 0.9)),
    medianErrMs: Math.round(quantile(errors, 0.5)),
    p90ErrMs: Math.round(quantile(errors, 0.9)),
    maxErrMs: Math.round(errors.at(-1) ?? Number.NaN),
  };
}
