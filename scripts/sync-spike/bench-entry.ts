// Browser side of the M5-T1 spike benchmark (bundled by vite.bench.config.mjs, driven by
// bench-browser.mjs). Everything runs locally in the page: no audio leaves the machine.
import { parseSubtitles } from "../../packages/subtitles/src/index";
import {
  alignEnvelope,
  detectSpeech,
  SpeechDetector,
  smoothActivity,
} from "../../packages/sync/src/index";
import {
  runBench,
  SMOOTH_RADIUS_FRAMES,
  syntheticFilm,
} from "../../packages/sync/src/testing/index";

const RATE = 16_000;
/** AudioWorklet render quantum: how the mic delivers samples in the real app. */
const QUANTUM = 128;

async function decode(bytes: Uint8Array): Promise<{ samples: Float32Array; decodeMs: number }> {
  const started = performance.now();
  const context = new OfflineAudioContext(1, 1, RATE);
  const buffer = await context.decodeAudioData(bytes.slice().buffer);
  return { samples: buffer.getChannelData(0), decodeMs: performance.now() - started };
}

/** Streaming VAD cost as a share of real time (0.001 = 0.1 % of one core while listening). */
function streamingCost(samples: Float32Array): number {
  const detector = new SpeechDetector(RATE);
  const started = performance.now();
  for (let at = 0; at < samples.length; at += QUANTUM)
    detector.push(samples.subarray(at, at + QUANTUM));
  return (performance.now() - started) / ((samples.length / RATE) * 1000);
}

function locateTimed(samples: Float32Array, srt: string, filmMs: number) {
  const { cues } = parseSubtitles(srt);
  const vadStarted = performance.now();
  const activity = smoothActivity(detectSpeech(samples, RATE), SMOOTH_RADIUS_FRAMES);
  const alignStarted = performance.now();
  const found = alignEnvelope(activity, cues, {
    searchFromMs: 0,
    searchToMs: filmMs - (samples.length / RATE) * 1000,
  });
  return { found, vadMs: alignStarted - vadStarted, alignMs: performance.now() - alignStarted };
}

export interface ClipRun {
  id: string;
  windowSec: number;
  errorMs: number | null;
  score: number;
  margin: number;
  decodeMs: number;
  vadMs: number;
  alignMs: number;
  streamingCpuShare: number;
}

/** Decodes one committed clip and locates its first `windowSec` seconds in the whole film. */
async function runClip(input: {
  id: string;
  base64: string;
  srt: string;
  truthMs: number;
  filmMs: number;
  windowSec: number;
}): Promise<ClipRun> {
  const bytes = Uint8Array.from(atob(input.base64), (c) => c.charCodeAt(0));
  const { samples, decodeMs } = await decode(bytes);
  const window = samples.subarray(0, Math.min(samples.length, input.windowSec * RATE));
  const { found, vadMs, alignMs } = locateTimed(window, input.srt, input.filmMs);
  return {
    id: input.id,
    windowSec: input.windowSec,
    errorMs: found ? found.mediaStartMs - input.truthMs : null,
    score: found?.score ?? 0,
    margin: found?.margin ?? 0,
    decodeMs,
    vadMs,
    alignMs,
    streamingCpuShare: streamingCost(samples),
  };
}

function runGrid(trials: number) {
  return runBench(syntheticFilm(), trials);
}

Object.assign(globalThis, { syncBench: { runClip, runGrid } });
