import { describe, expect, it } from "vitest";
import { detectSpeech, SpeechDetector, smoothActivity } from "./vad";

const RATE = 16_000;

/** `pattern` of [seconds, isTone] parts: 300 Hz tone bursts over faint noise. */
function signal(parts: [number, boolean][], toneGain = 0.3, noiseGain = 0.003): Float32Array {
  const total = parts.reduce((sum, [s]) => sum + s, 0);
  const out = new Float32Array(Math.round(total * RATE));
  let at = 0;
  let seed = 1;
  const noise = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed / 2147483647) * 2 - 1;
  };
  for (const [seconds, tone] of parts) {
    const n = Math.round(seconds * RATE);
    for (let i = 0; i < n; i++)
      out[at + i] =
        noiseGain * noise() + (tone ? toneGain * Math.sin((2 * Math.PI * 300 * i) / RATE) : 0);
    at += n;
  }
  return out;
}

const mean = (values: Float32Array, from: number, to: number) =>
  values.subarray(from, to).reduce((sum, v) => sum + v, 0) / (to - from);

describe("detectSpeech", () => {
  it("outputs one probability per 20 ms frame", () => {
    expect(detectSpeech(new Float32Array(RATE), RATE)).toHaveLength(50);
  });

  it("marks loud bursts as speech and the noise between them as silence", () => {
    const probs = detectSpeech(
      signal([
        [2, false],
        [1, true],
        [2, false],
      ]),
      RATE,
    );
    expect(mean(probs, 110, 145)).toBeGreaterThan(0.9); // inside the burst (2.2–2.9 s)
    expect(mean(probs, 160, 250)).toBeLessThan(0.1); // after it
  });

  it("adapts to a volume change: quiet speech after loud speech is still speech", () => {
    const loud = signal(
      [
        [2, false],
        [1, true],
        [2, false],
      ],
      0.5,
    );
    const quiet = signal(
      [
        [1, true],
        [2, false],
      ],
      0.05,
    );
    const both = new Float32Array(loud.length + quiet.length);
    both.set(loud);
    both.set(quiet, loud.length);
    const probs = detectSpeech(both, RATE);
    expect(mean(probs, 255, 295)).toBeGreaterThan(0.9); // the quiet burst (5.0–6.0 s)
  });

  it("gives the same frames whether fed at once or in odd-sized chunks", () => {
    const audio = signal([
      [1, false],
      [0.5, true],
      [1, false],
    ]);
    const whole = detectSpeech(audio, RATE);
    const detector = new SpeechDetector(RATE);
    const parts = [audio.subarray(0, 1234), audio.subarray(1234, 20_001), audio.subarray(20_001)];
    const chunked = parts.flatMap((part) => [...detector.push(part)]);
    expect(chunked).toEqual([...whole]);
  });

  it("does not read faint noise as speech after digital silence (muted mic, codec DTX)", () => {
    const muted = new Float32Array(RATE);
    const faint = signal([[2, false]], 0, 0.002);
    const both = new Float32Array(muted.length + faint.length);
    both.set(faint, muted.length);
    const probs = detectSpeech(both, RATE);
    expect(mean(probs, 50, 150)).toBeLessThan(0.1);
  });

  it("rejects options that would blow up memory or CPU", () => {
    expect(() => new SpeechDetector(RATE, { frameMs: 0 })).toThrow(RangeError);
    expect(() => new SpeechDetector(RATE, { floorWindowMs: 1e9 })).toThrow(RangeError);
    expect(() => smoothActivity(new Float32Array(10), 1e6)).toThrow(RangeError);
  });

  it("treats digital silence as silence", () => {
    expect([...detectSpeech(new Float32Array(RATE), RATE)].every((p) => p === 0)).toBe(true);
  });
});

describe("smoothActivity", () => {
  it("bridges short gaps and keeps the step centred", () => {
    const values = Float32Array.from([0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0]);
    const smooth = smoothActivity(values, 1);
    expect(smooth[4]).toBe(1); // gap of one frame filled
    expect(smooth[10]).toBe(0);
    expect(smooth[1]).toBeCloseTo(1 / 3); // ramps symmetrically around the block
    expect(smooth[7]).toBeCloseTo(1 / 3);
  });
});

describe("SpeechDetector.pendingSamples", () => {
  it("counts the samples of the unfinished frame", () => {
    const vad = new SpeechDetector(16_000); // 20 ms = 320 samples
    expect(vad.pendingSamples).toBe(0);
    vad.push(new Float32Array(500));
    expect(vad.pendingSamples).toBe(180);
  });
});
