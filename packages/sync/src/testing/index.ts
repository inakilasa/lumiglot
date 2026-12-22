// Test-only helpers of @lumiglot/sync: deterministic synthetic "film" audio for the spike.

export {
  type BenchRow,
  benchCondition,
  type LocateResult,
  locate,
  runBench,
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
export {
  degrade,
  degradedAnswer,
  engineBenchRow,
  FORCE_ASR,
  film,
  lockError,
  positions,
  renderTrial,
  runEngineBench,
  runTrial,
  sceneAnswer,
  type Trial,
  trialGrid,
  wordy,
} from "./engine-trials";
export {
  type Answer,
  type FakeAudioSource,
  FakeClock,
  type FakeTranscriber,
  fakeAudioSource,
  fakeTranscriber,
  perfectAnswer,
  spokenText,
} from "./fakes";
export type { FilmPlan } from "./film";
export {
  type FilmWords,
  FOLLOW_TRANSCRIBERS,
  type FollowTranscriberName,
} from "./follow-asr-fakes";
export {
  FOLLOW_LOCK_ERRORS_MS,
  FOLLOW_RATES,
  FOLLOW_SEEKS_MS,
  type FollowBenchRow,
  runFollowBench,
} from "./follow-bench";
export {
  driftTimeline,
  type FollowTrial,
  followTimeline,
  PAL_SPEEDUP,
  pausePoints,
  pauseTimeline,
  renderTimeline,
  type Segment,
  seekTimeline,
  timelineAnswer,
  timelineEndMs,
  truthAt,
  worseCorrections,
  worseUnpauses,
} from "./follow-trials";
export {
  type LockBenchOptions,
  type LockBenchRow,
  type LockTrial,
  lockBenchRow,
  lockTrial,
  runLockBench,
} from "./lock-bench";
export {
  heardActivity,
  type PauseBenchRow,
  pauseBenchRow,
  runPauseBench,
  runVerifyBench,
  VERIFY_LOCK_ERRORS_MS,
  type VerifyBenchRow,
  verifyBenchRow,
  verifyPositions,
  WORSE_SLACK_MS,
} from "./verify-bench";
export { encodeWav } from "./wav";
