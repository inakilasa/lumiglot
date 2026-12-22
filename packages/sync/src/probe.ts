import type { ProbeEvent, SyncProbe } from "./engine-types";

/** Transcript characters kept per ASR event. */
export const PROBE_TEXT_CHARS = 120;

/** Calls `probe` and swallows its errors: diagnostics must never break listening. */
export function emit(probe: SyncProbe | undefined, event: ProbeEvent): void {
  if (!probe) return;
  try {
    probe(event);
  } catch {
    // a faulty observer is not the engine's problem
  }
}

const toDb = (value: number) => (value > 0 ? Math.max(-120, 20 * Math.log10(value)) : -120);

/** Input level and VAD speech share over blocks of `blockMs` of audio. */
export class LevelMeter {
  private sumSquares = 0;
  private peak = 0;
  private samples = 0;
  private speechFrames = 0;
  private frames = 0;
  private readonly blockSamples: number;

  constructor(sampleRate: number, blockMs = 1000) {
    this.blockSamples = Math.max(1, Math.round((sampleRate * blockMs) / 1000));
  }

  /** Feeds a chunk and its VAD frames; returns a reading when a block was completed. */
  push(chunk: Float32Array, vadFrames: Float32Array, heardMs: number): ProbeEvent | undefined {
    for (const v of chunk) {
      this.sumSquares += v * v;
      this.peak = Math.max(this.peak, Math.abs(v));
    }
    this.samples += chunk.length;
    for (const p of vadFrames) if (p > 0.5) this.speechFrames++;
    this.frames += vadFrames.length;
    if (this.samples < this.blockSamples) return undefined;
    const reading: ProbeEvent = {
      kind: "level",
      heardMs,
      rmsDbfs: toDb(Math.sqrt(this.sumSquares / this.samples)),
      peakDbfs: toDb(this.peak),
      speechShare: this.frames ? this.speechFrames / this.frames : 0,
    };
    this.sumSquares = this.peak = this.samples = this.speechFrames = this.frames = 0;
    return reading;
  }
}
