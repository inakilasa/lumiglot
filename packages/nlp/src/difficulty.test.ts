import type { Cue } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import { trackDifficulty } from "./difficulty";
import { englishPack } from "./en/pack";
import { parseFrequencyList } from "./frequency";

const pack = englishPack(parseFrequencyList(["the", "cat", "sat", "on", "mat"].join("\n")));
const hard = new Set(["eradicate"]);
const isUnknown = (w: string) => hard.has(w.toLowerCase());

/** `count` cues of `text`, each lasting `lengthMs`, back to back. */
function cues(text: string, count: number, lengthMs: number): Cue[] {
  return Array.from({ length: count }, (_, i) => ({
    id: String(i),
    startMs: i * lengthMs,
    endMs: (i + 1) * lengthMs,
    text,
  }));
}

describe("trackDifficulty", () => {
  it("is easy when nothing is unknown and speech is slow", () => {
    const result = trackDifficulty(cues("the cat sat on the mat", 10, 6000), pack, isUnknown);
    expect(result?.label).toBe("easy");
    expect(result?.words).toBe(60);
    expect(result?.unknownRatio).toBe(0);
    expect(result?.wordsPerMinute).toBeCloseTo(60);
  });

  it("raises the label with the unknown-word ratio", () => {
    const at = (text: string) => trackDifficulty(cues(text, 10, 6000), pack, isUnknown)?.label;
    expect(at("the cat sat on the mat the cat sat on the eradicate")).toBe("medium"); // 1/12
    expect(at("the cat sat on the mat the cat eradicate")).toBe("hard"); // 1/9
    expect(at("eradicate eradicate the cat")).toBe("veryHard");
  });

  it("moves one step up for fast speech", () => {
    const slow = trackDifficulty(cues("the cat sat on the mat", 10, 6000), pack, isUnknown);
    const fast = trackDifficulty(cues("the cat sat on the mat", 10, 1500), pack, isUnknown);
    expect(slow?.label).toBe("easy");
    expect(fast?.label).toBe("medium");
  });

  it("measures slang density and counts it as a step", () => {
    const result = trackDifficulty(cues("the cat is dude", 10, 6000), pack, () => false);
    expect(result?.slangDensity).toBeCloseTo(0.25);
    expect(result?.label).toBe("medium");
  });

  it("gives no label for a track that is too short or has no duration", () => {
    expect(trackDifficulty(cues("the cat", 3, 1000), pack, isUnknown)).toBeUndefined();
    expect(trackDifficulty([], pack, isUnknown)).toBeUndefined();
    expect(trackDifficulty(cues("the cat sat on the mat", 10, 0), pack, isUnknown)).toBeUndefined();
  });
});
