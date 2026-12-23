import { describe, expect, it } from "vitest";
import {
  collapseLoops,
  guardMoonshineText,
  MOONSHINE_MIN_AUDIO_MS,
  moonshineTokenCap,
} from "./asr-guards";

const seconds = (s: number) => Math.round(s * 16_000);

describe("moonshineTokenCap", () => {
  it("follows the audio length: 6 tokens per second, floor 6, ceiling 96", () => {
    expect(moonshineTokenCap(seconds(1))).toBe(6);
    expect(moonshineTokenCap(seconds(3))).toBe(18);
    expect(moonshineTokenCap(seconds(10))).toBe(60);
    expect(moonshineTokenCap(seconds(30))).toBe(96);
  });

  it("refuses windows shorter than the minimum", () => {
    expect(moonshineTokenCap(seconds(MOONSHINE_MIN_AUDIO_MS / 1000) - 1)).toBe(0);
    expect(moonshineTokenCap(0)).toBe(0);
  });
});

describe("collapseLoops", () => {
  it("keeps one copy of a run repeated three times or more", () => {
    expect(collapseLoops("you you you you")).toBe("you");
    expect(collapseLoops("I said you know, you know, you know what")).toBe("I said you know, what");
    expect(collapseLoops("and then a b c a b c a b c the end")).toBe("and then a b c the end");
  });

  it("leaves ordinary repetition and text alone", () => {
    expect(collapseLoops("that that is")).toBe("that that is");
    expect(collapseLoops("No, no. I don't think so.")).toBe("No, no. I don't think so.");
    expect(collapseLoops("")).toBe("");
  });
});

describe("guardMoonshineText", () => {
  it("passes normal speech through, trimmed", () => {
    expect(guardMoonshineText("  The quick brown fox jumps. ", seconds(3))).toBe(
      "The quick brown fox jumps.",
    );
  });

  it("abstains when there are more words than the audio can hold", () => {
    const invented = Array.from({ length: 20 }, (_, k) => `word${k}`).join(" ");
    expect(guardMoonshineText(invented, seconds(2))).toBe("");
  });

  it("collapses a loop before counting, so a looped short line survives as one copy", () => {
    expect(guardMoonshineText("help me help me help me help me help me", seconds(2))).toBe(
      "help me",
    );
  });
});
