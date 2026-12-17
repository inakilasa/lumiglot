// Public API of @lumiglot/sync. Export only from this file.

export {
  ALIGN_LIMITS,
  alignEnvelope,
  type EnvelopeAlignment,
  type EnvelopeAlignOptions,
  type EnvelopeCandidate,
  type EnvelopeCandidates,
  envelopeCandidates,
} from "./align";
export { correlateAtLags } from "./correlate";
export { cueActivity, downsample } from "./cue-activity";
export {
  type AudioSource,
  DEFAULT_LOCATE_OPTIONS,
  ENGINE_SAMPLE_RATE,
  type LocateOptions,
  type LocateResult,
  type LocateStats,
  type SyncPorts,
  type Transcriber,
} from "./engine-types";
export {
  type Agreement,
  type AgreementOptions,
  agreeOffset,
  nextSuspect,
  relocation,
  resumeMediaMs,
  SUSPECT_MAX_AGE,
  type Suspect,
  speechOnset,
} from "./follow-policy";
export {
  DEFAULT_FOLLOW_OPTIONS,
  type FollowEnd,
  type FollowEvent,
  type FollowEventBody,
  type FollowLock,
  type FollowOptions,
  type FollowSession,
  MAX_CHECK_EVERY_MS,
} from "./follow-types";
export { LOST_AFTER_MISMATCHES } from "./follower";
export {
  alignWindowMs,
  DEFAULT_LOCK_POLICY,
  decideLock,
  type LockDecision,
  type LockPolicyOptions,
  nextCheckpointMs,
} from "./lock-policy";
export { MediaClock } from "./media-clock";
export {
  DEFAULT_PAUSE_OPTIONS,
  type PauseEvidence,
  type PauseOptions,
  pauseEvidence,
} from "./pause";
export { SyncEngine } from "./sync-engine";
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
