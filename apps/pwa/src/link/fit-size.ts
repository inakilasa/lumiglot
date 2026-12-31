/** Smallest and largest text, as parts of the shorter side of the window. */
export const FIT_MIN_PX = 14;
export const FIT_MAX_PX = 180;
export const FIT_BASE = 0.1;

/** The biggest size we would like at all (the learner's scale lifts or lowers it). */
export function fitCap(shorterSide: number, scale: number): number {
  return Math.min(FIT_MAX_PX, Math.max(FIT_MIN_PX, shorterSide * FIT_BASE * scale));
}

/**
 * The largest size in [FIT_MIN_PX, cap] for which `fits(size)` is true, found by halving
 * (about 8 measurements). If even the smallest does not fit it is still used (never smaller).
 */
export function largestFitting(cap: number, fits: (size: number) => boolean): number {
  if (fits(cap)) return cap;
  let low = FIT_MIN_PX;
  let high = cap;
  for (let i = 0; i < 8 && high - low > 0.5; i++) {
    const mid = (low + high) / 2;
    if (fits(mid)) low = mid;
    else high = mid;
  }
  return Math.floor(low * 2) / 2;
}

/**
 * A scale under 1 always makes the text smaller, even when the box (not the cap) limits it: the
 * fit is found at full size, then scaled. A scale over 1 only raises the cap (never overflows).
 */
export function scaledFit(fittedAtFullCap: number, scale: number): number {
  return scale < 1 ? Math.max(FIT_MIN_PX, fittedAtFullCap * scale) : fittedAtFullCap;
}
