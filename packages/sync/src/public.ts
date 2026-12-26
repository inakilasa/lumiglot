// What `npm install @lumiglot/sync` exposes (M10-T3). A small stable subset of ./index.ts:
// find where a recording sits in a subtitle track by comparing "who is speaking when".
// Left out on purpose: the live engine, ASR model store, diagnostics and `./testing`; they are
// wired to the app (mic, models, UI) and still change often. A test keeps every name here also
// exported by ./index.ts.

export {
  ALIGN_LIMITS,
  alignEnvelope,
  type EnvelopeAlignment,
  type EnvelopeAlignOptions,
  type EnvelopeCandidate,
  type EnvelopeCandidates,
  envelopeCandidates,
} from "./align";
export { cueActivity, downsample } from "./cue-activity";
export { StreamResampler } from "./resampler";
export {
  DEFAULT_SMOOTH_RADIUS,
  DEFAULT_VAD_OPTIONS,
  detectSpeech,
  SpeechDetector,
  smoothActivity,
  type VadOptions,
} from "./vad";
