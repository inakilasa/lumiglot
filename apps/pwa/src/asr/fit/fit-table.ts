import {
  type AsrModelId,
  CITRINET_ES,
  CITRINET_FR,
  CITRINET_IT,
  MOONSHINE_TINY,
  WHISPER_TINY,
} from "@lumiglot/sync";

/**
 * The numbers behind the estimate (ADR-0008). Each one says whether it was MEASURED (where, how)
 * or is an ASSUMPTION. Measurements are headless Chromium on the reference desktop
 * (i7-9700F, 1 WASM thread as in the app), never iOS Safari: they compare models, they are not a
 * phone budget.
 */
export type PlatformClass = "apple-mobile" | "android" | "desktop";

export interface ModelCost {
  /** Peak renderer memory above a blank page, MB. MEASURED (worst run, ADR-0004 / ADR-0007). */
  readonly peakMb: number;
  /** Median ms per window in the app on the reference desktop. MEASURED (ADR-0007 memory run). */
  readonly windowMs: number;
  /** Typical seconds of audio per window. ASSUMPTION within the model's window rules. */
  readonly windowSeconds: number;
}

/**
 * ADR-0022, MEASURED on a cloud machine with one thread: +304 MB for the model alone, and slightly
 * less than Moonshine in the same run of the app. The estimate leaves room above the first number.
 */
const CITRINET_COST: ModelCost = { peakMb: 500, windowMs: 300, windowSeconds: 3 };

export const MODEL_COST: Readonly<Record<AsrModelId, ModelCost>> = {
  // Spike page +697 MB (ADR-0004), in-app run +368 MB (ADR-0007): the larger one is used.
  [MOONSHINE_TINY]: { peakMb: 700, windowMs: 192, windowSeconds: 3 },
  [CITRINET_FR]: CITRINET_COST,
  [CITRINET_IT]: CITRINET_COST,
  [CITRINET_ES]: CITRINET_COST,
  // In-app runs +880 MB (ADR-0007) to +1,468 MB (ADR-0004 spike): the larger one is used.
  [WHISPER_TINY]: { peakMb: 1470, windowMs: 2163, windowSeconds: 5 },
};

/** Preference when several fit: the one-language models are faster and more accurate (ADR-0007, 0022). */
export const PREFERENCE: readonly AsrModelId[] = [
  MOONSHINE_TINY,
  CITRINET_ES,
  CITRINET_FR,
  CITRINET_IT,
  WHISPER_TINY,
];

/**
 * Fastest CPU-timing slice on the reference desktop, ms. MEASURED in headless Chromium with the
 * app's procedure (2 runs: 5.2 ms). Node reached 2.0 ms only after its optimising JIT tier, which
 * Chromium did not reach within the timing budget: engines differ, so the timing is coarse.
 */
export const REFERENCE_SLICE_MS = 5.2;

/**
 * Memory a page may use for the model, MB. ASSUMPTION: browsers publish no per-page limit, Safari
 * gives no memory hint at all. Known point: on a 4 GB iPhone 13 the page closed with Whisper in use
 * (1,470 MB peak class) — so the iPhone/iPad budget sits below that.
 */
export function memoryBudgetMb(platform: PlatformClass, memoryGb: number | undefined): number {
  if (memoryGb !== undefined && platform !== "apple-mobile") {
    // Same rule as `memoryKnown` in estimate.ts.
    return Math.round(memoryGb * 1024 * 0.35);
  }
  return platform === "desktop" ? 2000 : 1000;
}

/** Peak share of the budget below which the model "should fit"; up to 1 it "may be tight". */
export const FITS_SHARE = 0.6;

/**
 * Slowdown against the reference when no timing ran. ASSUMPTION (phones are slower; a mid-range
 * Android more so than a recent iPhone).
 */
export const DEFAULT_SLOWDOWN: Readonly<Record<PlatformClass, number>> = {
  "apple-mobile": 1.5,
  android: 3,
  desktop: 1,
};

/** ASSUMPTION: with ≤ 2 cores the page, the microphone and the model share them. */
export const FEW_CORES = 2;
export const FEW_CORES_PENALTY = 1.5;

/** Window time ÷ audio length. ≤ FAST: keeps up easily; ≤ KEEPS_UP: keeps up; above: too slow. */
export const FAST_RATIO = 0.35;
export const KEEPS_UP_RATIO = 0.8;

/** Free space kept beside a download: 20 % + 50 MB (ASSUMPTION; the browser may evict near its quota). */
export const storageNeeded = (bytes: number) => bytes * 1.2 + 50_000_000;

/**
 * Bump when the speech runtime changes: "too slow" marks are kept per model and version (a new
 * runtime may be faster), crash marks are kept across versions (the page dying is not retried
 * by itself).
 */
export const SPEECH_CODE_VERSION = "t10";
