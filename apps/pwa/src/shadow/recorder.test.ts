import type { AudioSource } from "@lumiglot/sync";
import { describe, expect, it } from "vitest";
import { limitSamples } from "./pcm";
import { recordVoice } from "./recorder";

/** A fake microphone: yields `chunks` (or forever), notes when it was released. */
function fakeSource(chunk: number, count = Number.POSITIVE_INFINITY) {
  const state = { released: false, opened: 0 };
  const source: AudioSource = {
    sampleRate: 16_000,
    async *stream(signal) {
      state.opened += 1;
      signal.addEventListener("abort", () => {
        state.released = true;
      });
      for (let i = 0; i < count && !signal.aborted; i += 1) {
        await Promise.resolve();
        yield new Float32Array(chunk).fill(0.1);
      }
      state.released = true;
    },
  };
  return { source, state };
}

describe("recordVoice", () => {
  it("stops at the hard limit and releases the microphone", async () => {
    const { source, state } = fakeSource(16_000);
    const { pcm, hitLimit } = await recordVoice(
      new AbortController().signal,
      () => undefined,
      source,
    );
    expect(pcm.length).toBe(limitSamples(16_000));
    expect(hitLimit).toBe(true);
    expect(state.released).toBe(true);
  });

  it("keeps what was recorded when the learner stops", async () => {
    const { source, state } = fakeSource(1_000);
    const stop = new AbortController();
    const { pcm, hitLimit } = await recordVoice(
      stop.signal,
      (samples) => samples >= 3_000 && stop.abort(),
      source,
    );
    expect(pcm.length).toBe(3_000);
    expect(hitLimit).toBe(false);
    expect(state.released).toBe(true);
  });

  it("reports progress capped at the limit", async () => {
    const { source } = fakeSource(100_000, 4);
    const seen: number[] = [];
    await recordVoice(new AbortController().signal, (s) => seen.push(s), source);
    expect(seen).toEqual([100_000, 200_000, limitSamples(16_000)]);
  });

  it("passes on a microphone error", async () => {
    const source: AudioSource = {
      sampleRate: 16_000,
      stream: () => ({
        [Symbol.asyncIterator]: () => ({ next: () => Promise.reject(new Error("denied")) }),
      }),
    };
    await expect(
      recordVoice(new AbortController().signal, () => undefined, source),
    ).rejects.toThrow("denied");
  });
});
