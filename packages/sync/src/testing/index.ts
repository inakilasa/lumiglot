// Test-only helpers of @lumiglot/sync: deterministic synthetic "film" audio for the spike.

export {
  type BenchRow,
  benchCondition,
  type LocateResult,
  locate,
  runBench,
  SMOOTH_RADIUS_FRAMES,
  WRONG_LOCK_MS,
} from "./bench";
export {
  CLIP_RATE,
  CLIPS,
  type ClipSpec,
  FILM_DURATION_MS,
  renderClip,
  syntheticFilm,
} from "./clips";
export type { FilmPlan } from "./film";
export { encodeWav } from "./wav";
