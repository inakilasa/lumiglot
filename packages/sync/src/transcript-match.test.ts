import type { Cue } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import { matchTranscript, transcriptWords, wordOverlap } from "./transcript-match";

const cue = (id: string, startMs: number, endMs: number, text: string): Cue => ({
  id,
  startMs,
  endMs,
  text,
});

const CUES: Cue[] = [
  cue("1", 0, 4000, "Mister Quilter is the apostle of the middle classes."),
  cue("2", 4500, 8000, "And we are glad to welcome his gospel."),
  cue("3", 20_000, 24_000, "Nor is his manner less interesting than his matter."),
  cue("4", 24_500, 28_000, "He tells us that at this festive season of the year"),
  cue("5", 60_000, 64_000, "Linnell's pictures are a sort of Up Guards and at 'em paintings."),
];

describe("transcriptWords", () => {
  it("lowercases, strips punctuation and accents, keeps letters and digits", () => {
    expect(transcriptWords(" ¿Qué tal, Señor García? 3 días.")).toEqual([
      "que",
      "tal",
      "senor",
      "garcia",
      "3",
      "dias",
    ]);
  });

  it("keeps apostrophes inside words and drops Whisper bracket tags", () => {
    expect(transcriptWords("[Music] Linnell's (laughs) it's")).toEqual(["linnell's", "it's"]);
  });
});

describe("wordOverlap", () => {
  it("is 1 when every heard word appears in order", () => {
    expect(wordOverlap(["glad", "to", "welcome"], ["we", "are", "glad", "to", "welcome"])).toBe(1);
  });

  it("is 0 for unrelated words and for nothing heard", () => {
    expect(wordOverlap(["banana"], ["apple", "pear"])).toBe(0);
    expect(wordOverlap([], ["apple"])).toBe(0);
  });

  it("forgives one typo in longer words but not in short ones", () => {
    expect(wordOverlap(["quilter"], ["quilters"])).toBe(1);
    expect(wordOverlap(["it"], ["is"])).toBe(0);
    expect(wordOverlap(["work"], ["word"])).toBe(0);
  });

  it("weights long words more than function words", () => {
    const onlyFunctionWords = wordOverlap(["the", "of", "gospel"], ["the", "of"]);
    const onlyContentWord = wordOverlap(["the", "of", "gospel"], ["gospel"]);
    expect(onlyContentWord).toBeGreaterThan(onlyFunctionWords);
  });
});

describe("matchTranscript", () => {
  const options = { windowMs: 8000 };

  it("picks the candidate whose cues contain the heard words", () => {
    const heard = "glad to welcome his gospel";
    const result = matchTranscript(heard, CUES, [20_000, 1000, 60_000], options);
    expect(result.mediaStartMs).toBe(1000);
    expect(result.score).toBeGreaterThan(0.9);
    expect(result.margin).toBeGreaterThan(0.5);
    expect(result.scores).toHaveLength(3);
  });

  it("abstains (null) when too few words were heard", () => {
    const result = matchTranscript("gospel", CUES, [0, 20_000], options);
    expect(result.mediaStartMs).toBeNull();
  });

  it("abstains when no candidate scores above minScore", () => {
    const heard = "completely different words spoken somewhere else";
    const result = matchTranscript(heard, CUES, [0, 20_000], options);
    expect(result.mediaStartMs).toBeNull();
    expect(result.score).toBeLessThan(0.5);
  });

  it("uses slack so cues starting just after the window still count", () => {
    const heard = "he tells us that at this festive season";
    const result = matchTranscript(heard, CUES, [15_000, 60_000], { windowMs: 8000 });
    expect(result.mediaStartMs).toBe(15_000);
  });

  it("margin is the full score when there is a single candidate", () => {
    const result = matchTranscript("glad to welcome his gospel", CUES, [1000], options);
    expect(result.margin).toBe(result.score);
  });

  it("rejects empty candidate lists and bad windows", () => {
    expect(() => matchTranscript("a b c", CUES, [], options)).toThrow(RangeError);
    expect(() => matchTranscript("a b c", CUES, [0], { windowMs: 0 })).toThrow(RangeError);
  });
});
