import { describe, expect, it } from "vitest";
import { type Checkpoint, Listener } from "./listener";

const confirm = (alignedMs: number): Extract<Checkpoint, { kind: "confirm" }> => ({
  kind: "confirm",
  decision: {
    kind: "confirm",
    candidates: [{ mediaStartMs: 100_000, score: 0.3, coarseScore: 0.3 }],
    margin: 0.01,
    nextCheckMs: 0,
  },
  alignedMs,
  persistentEnds: [100_000 + alignedMs],
});

describe("Listener.question", () => {
  const setup = {
    sampleRate: 16_000,
    cues: [{ id: "1", startMs: 0, endMs: 1_000, text: "hi" }],
    searchFromMs: 0,
    searchToMs: 3_600_000,
    policy: {},
    maxAsrMs: 8_000,
  };

  it("ends the ASR window at the last full VAD frame, even when less than asrMs was heard", () => {
    const listener = new Listener(setup);
    const heard = Float32Array.from({ length: 80_100 }, (_, i) => i); // 250 frames + 100 samples
    listener.push(heard);
    const question = listener.question(confirm(5_000), 8_000);
    expect(question.pcm.length).toBe(80_000);
    expect(question.pcm[question.pcm.length - 1]).toBe(79_999);
    expect(question.windowMs).toBe(5_000);
    expect(question.heardMs).toBe(5_000);
    expect(question.starts).toEqual([100_000]);
    expect(question.persistent).toEqual([100_000]);
  });

  it("takes the last asrMs before the partial frame when more was heard", () => {
    const listener = new Listener(setup);
    listener.push(Float32Array.from({ length: 160_100 }, (_, i) => i)); // 10 s + 100 samples
    const question = listener.question(confirm(10_000), 8_000);
    expect(question.pcm.length).toBe(128_000);
    expect(question.pcm[0]).toBe(32_000);
    expect(question.pcm[question.pcm.length - 1]).toBe(159_999);
    expect(question.starts).toEqual([102_000]);
  });
});

describe("Listener windows for text-first locate", () => {
  const setup = {
    sampleRate: 16_000,
    cues: [{ id: "1", startMs: 0, endMs: 1_000, text: "hi" }],
    searchFromMs: 0,
    searchToMs: 3_600_000,
    policy: {},
    maxAsrMs: 4_000,
  };

  it("gives the PCM between two heard times, clipped to what is kept", () => {
    const listener = new Listener(setup);
    listener.push(Float32Array.from({ length: 96_000 }, (_, i) => i)); // 6 s
    const pcm = listener.pcmBetween(5_000, 5_500);
    expect([pcm.length, pcm[0], pcm.at(-1)]).toEqual([8_000, 80_000, 87_999]);
    expect(listener.pcmBetween(0, 6_000).length).toBeLessThanOrEqual(4_000 * 16 + 320);
    expect(listener.pcmBetween(5_900, 9_000).length).toBe(1_600);
  });

  it("gives the VAD frames heard since a time, one per 20 ms", () => {
    const listener = new Listener(setup);
    listener.push(new Float32Array(16_000 + 100)); // 50 frames and a partial one
    expect(listener.frameEndMs).toBe(1_000);
    expect(listener.vadSince(600).length).toBe(20);
    expect(listener.vadSince(0).length).toBe(50);
  });
});
