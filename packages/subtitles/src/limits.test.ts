import { describe, expect, it } from "vitest";
import { SUBTITLE_LIMITS } from "./limits";
import { parseSubtitles } from "./parse";

const cueBlock = (i: number) => `${i}\n00:00:01,000 --> 00:00:02,000\nLine ${i}\n`;

describe("limits on untrusted input", () => {
  it("rejects input over the size limit", () => {
    const huge = "x".repeat(SUBTITLE_LIMITS.maxChars + 1);
    expect(() => parseSubtitles(huge)).toThrow(expect.objectContaining({ code: "too-large" }));
  });

  it("rejects more cues than allowed", () => {
    const blocks = Array.from({ length: SUBTITLE_LIMITS.maxCues + 1 }, (_, i) => cueBlock(i + 1));
    expect(() => parseSubtitles(blocks.join("\n"))).toThrow(
      expect.objectContaining({ code: "too-many-cues" }),
    );
  });

  it("accepts exactly the maximum number of cues", () => {
    const blocks = Array.from({ length: SUBTITLE_LIMITS.maxCues }, (_, i) => cueBlock(i + 1));
    expect(parseSubtitles(blocks.join("\n")).cues).toHaveLength(SUBTITLE_LIMITS.maxCues);
  });

  it("truncates absurdly long cue text", () => {
    const text = "a".repeat(SUBTITLE_LIMITS.maxCueTextChars * 3);
    const [cue] = parseSubtitles(`1\n00:00:01,000 --> 00:00:02,000\n${text}\n`).cues;
    expect(cue?.text).toHaveLength(SUBTITLE_LIMITS.maxCueTextChars);
  });

  it("does not split a surrogate pair when truncating", () => {
    const text = `${"a".repeat(SUBTITLE_LIMITS.maxCueTextChars - 1)}😀`;
    const [cue] = parseSubtitles(`1\n00:00:01,000 --> 00:00:02,000\n${text}\n`).cues;
    expect(cue?.text).toBe("a".repeat(SUBTITLE_LIMITS.maxCueTextChars - 1));
  });

  it("reports files without cues", () => {
    expect(() => parseSubtitles("just some text\n")).toThrow(
      expect.objectContaining({ code: "no-cues" }),
    );
  });

  it("stays fast on pathological markup (no catastrophic backtracking)", () => {
    const evil = `1\n00:00:01,000 --> 00:00:02,000\n${"<".repeat(200_000)}${"{\\".repeat(100_000)}\n`;
    const started = performance.now();
    parseSubtitles(evil);
    expect(performance.now() - started).toBeLessThan(1_000);
  });
});
