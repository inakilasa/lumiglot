// Public API of @lumiglot/sync. Export only from this file.

export { ActivityRun } from "./activity-run";
export {
  ALIGN_LIMITS,
  alignEnvelope,
  type EnvelopeAlignment,
  type EnvelopeAlignOptions,
  type EnvelopeCandidate,
  type EnvelopeCandidates,
  envelopeCandidates,
} from "./align";
export {
  collapseLoops,
  guardMoonshineText,
  MOONSHINE_MIN_AUDIO_MS,
  MOONSHINE_TEXT_WINDOWS,
  moonshineTokenCap,
} from "./asr-guards";
export {
  ASR_MANIFEST,
  ASR_MODEL_IDS,
  type AsrFamily,
  type AsrFile,
  type AsrManifest,
  type AsrModel,
  type AsrModelId,
  asrModel,
  CITRINET_ES,
  CITRINET_FR,
  CITRINET_IT,
  MOONSHINE_TINY,
  totalBytes,
  WHISPER_TINY,
} from "./asr-manifest";
export { ChunkQueue } from "./chunk-queue";
export { correlateAtLags } from "./correlate";
export { ctcText, parsePieces } from "./ctc-text";
export { cueActivity, downsample } from "./cue-activity";
export {
  type AsrLogEntry,
  DIAGNOSTICS_LIMITS,
  type DiagnosticsSnapshot,
  type LevelSummary,
  type SessionSnapshot,
  SyncDiagnostics,
  type TimelineEntry,
} from "./diagnostics";
export {
  clockText,
  diagnosticFindings,
  FINDING_THRESHOLDS,
  type Finding,
  type FindingCode,
  formatReport,
} from "./diagnostics-report";
export {
  type AsrReason,
  type AsrSkip,
  type AudioSource,
  DEFAULT_LOCATE_OPTIONS,
  ENGINE_SAMPLE_RATE,
  type LocateOptions,
  type LocateResult,
  type LocateStats,
  type ProbeAsr,
  type ProbeCheckpoint,
  type ProbeEvent,
  type SyncPorts,
  type SyncProbe,
  type Transcriber,
} from "./engine-types";
export {
  type HypothesisVerdict,
  hypothesisQuestion,
  judgeHypotheses,
} from "./follow-asr";
export {
  type Agreement,
  type AgreementOptions,
  agreeOffset,
  LOST_AFTER_MISMATCHES,
  nextSuspect,
  relocation,
  resumeMediaMs,
  SUSPECT_MAX_AGE,
  type Suspect,
  speechOnset,
  trustAfter,
} from "./follow-policy";
export {
  type AsrVerdict,
  DEFAULT_FOLLOW_OPTIONS,
  type FollowAsrCheck,
  type FollowEnd,
  type FollowEvent,
  type FollowEventBody,
  type FollowLock,
  type FollowOptions,
  type FollowSession,
  MAX_CHECK_EVERY_MS,
  type RelocatedVia,
  type SearchOutcome,
} from "./follow-types";
export {
  alignWindowMs,
  DEFAULT_LOCK_POLICY,
  decideLock,
  type LockDecision,
  type LockPolicyOptions,
  nextCheckpointMs,
} from "./lock-policy";
export { type LogMel, logMel, MEL_BANDS } from "./log-mel";
export { MediaClock } from "./media-clock";
export {
  type DownloadProgress,
  type ModelCachePort,
  type ModelStatus,
  ModelStore,
  type ModelStoreDeps,
  ModelStoreError,
  type ModelStoreErrorCode,
} from "./model-store";
export {
  DEFAULT_PAUSE_OPTIONS,
  type PauseEvidence,
  type PauseOptions,
  pauseEvidence,
} from "./pause";
export { LevelMeter, PROBE_TEXT_CHARS } from "./probe";
export {
  DEFAULT_RATE_OPTIONS,
  fitRate,
  RATE_MIN_MARGIN,
  type RateFit,
  type RateOptions,
  type RatePoint,
  RateTracker,
  stretchActivity,
} from "./rate-drift";
export {
  DEFAULT_REJECTION_RULE,
  type NearRejected,
  nearRejected,
  type RejectedPosition,
  type RejectionRule,
  requiredAsrScore,
  requiredMargin,
} from "./rejection";
export { StreamResampler } from "./resampler";
export { SyncEngine } from "./sync-engine";
export {
  type ListenIntervals,
  listenIntervals,
  NORMAL_INTERVALS,
  runSyncSession,
  SAVER_INTERVALS,
  type SyncSessionEvent,
  type SyncSessionOptions,
  type SyncStopReason,
} from "./sync-session";
export {
  DEFAULT_TAB_OFFSET_OPTIONS,
  fitTwoLocks,
  KNOWN_SCALES,
  searchTabOffset,
  type TabLockPoint,
  type TabOffsetDecision,
  type TabOffsetMap,
  type TabOffsetOptions,
  type TabOffsetPeak,
  type TabOffsetSearch,
  TWO_LOCKS_MIN_APART_MS,
} from "./tab-offset";
export {
  type CandidateScore,
  matchTranscript,
  type TranscriptMatch,
  type TranscriptMatchOptions,
  transcriptWords,
  wordOverlap,
} from "./transcript-match";
export {
  DEFAULT_SMOOTH_RADIUS,
  DEFAULT_VAD_OPTIONS,
  detectSpeech,
  SpeechDetector,
  smoothActivity,
  type VadOptions,
} from "./vad";
export {
  DEFAULT_VERIFY_OPTIONS,
  type Verification,
  type VerifyOptions,
  verifyLock,
} from "./verify";
