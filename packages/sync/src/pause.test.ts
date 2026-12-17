import type { Cue } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import { cueActivity } from "./cue-activity";
import { pauseEvidence } from "./pause";

const FRAME = 20;
const cue = (startMs: number, endMs: number): Cue => ({
  id: String(startMs),
  startMs,
  endMs,
  text: "x",
});

/** Lines of 2 s every 3 s from 0 to 60 s, then a silent scene until 120 s. */
const cues: Cue[] = [];
for (let t = 0; t < 60_000; t += 3_000) cues.push(cue(t, t + 2_000));

/** What the mic hears from media time `fromMs` for `ms`, the TV going quiet after `pauseAtMs`. */
function heard(fromMs: number, ms: number, pauseAtMs = ms): Float32Array {
  const activity = cueActivity(cues, fromMs, fromMs + ms, FRAME);
  activity.fill(0, Math.floor(pauseAtMs / FRAME));
  return activity;
}

describe("pauseEvidence", () => {
  it("sees no pause while the dialogue is heard", () => {
    expect(pauseEvidence(heard(10_000, 20_000), cues, 10_000)).toMatchObject({ kind: "playing" });
  });

  it("detects a pause and freezes at the end of the last speech heard", () => {
    // Paused 6.5 s into the window (media 16.5 s, mid-line 15–17 s): the last speech heard ends there.
    const evidence = pauseEvidence(heard(10_000, 20_000, 6_500), cues, 10_000);
    expect(evidence).toMatchObject({ kind: "paused", silentSinceMs: 6_500 });
    if (evidence.kind === "paused") expect(evidence.missedSpeechMs).toBeGreaterThanOrEqual(4_000);
  });

  it("waits until enough expected speech was missed", () => {
    expect(pauseEvidence(heard(10_000, 20_000, 16_000), cues, 10_000).kind).toBe("playing");
  });

  it("never calls a silent scene a pause", () => {
    expect(pauseEvidence(new Float32Array(1_000), cues, 70_000)).toMatchObject({
      kind: "playing",
      missedSpeechMs: 0,
    });
  });

  it("detects a pause that started before the window, without inventing a freeze point", () => {
    expect(pauseEvidence(new Float32Array(1_000), cues, 20_000)).toMatchObject({
      kind: "paused",
      silentSinceMs: null,
    });
  });

  it("ignores short noises after the pause (a cough is not dialogue)", () => {
    const activity = heard(10_000, 20_000, 6_500);
    activity.fill(1, 600, 610); // 200 ms burst at 12 s
    expect(pauseEvidence(activity, cues, 10_000)).toMatchObject({
      kind: "paused",
      silentSinceMs: 6_500,
    });
  });

  it("tolerates a lock that is a little early", () => {
    // The lock thinks the film is 1 s behind: the gap before the next line looks 1 s longer.
    expect(pauseEvidence(heard(10_000, 20_000), cues, 9_000).kind).toBe("playing");
  });

  it("rejects bad options", () => {
    const activity = heard(0, 10_000);
    expect(() => pauseEvidence(activity, cues, Number.NaN)).toThrow(RangeError);
    expect(() => pauseEvidence(activity, cues, 0, { frameMs: 0 })).toThrow(RangeError);
    expect(() => pauseEvidence(activity, cues, 0, { minMissedSpeechMs: 0 })).toThrow(RangeError);
    expect(() => pauseEvidence(activity, cues, 0, { speechThreshold: 0 })).toThrow(RangeError);
    expect(() => pauseEvidence(activity, cues, 0, { speechThreshold: 1.5 })).toThrow(RangeError);
  });
});
