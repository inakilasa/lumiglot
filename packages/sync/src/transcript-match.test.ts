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

  it("keeps text after an unclosed bracket", () => {
    expect(transcriptWords("[Music] hello (world")).toEqual(["hello", "world"]);
    expect(transcriptWords("a ] b ) c [d] e")).toEqual(["a", "b", "c", "e"]);
  });

  it("stays linear on hostile input (CodeQL js/polynomial-redos)", () => {
    const hostile = `${"[(".repeat(100_000)} tail`;
    const started = performance.now();
    expect(transcriptWords(hostile)).toEqual(["tail"]);
    expect(transcriptWords(`${"[".repeat(100_000)}x`)).toEqual(["x"]);
    expect(transcriptWords(`${"(".repeat(100_000)}y`)).toEqual(["y"]);
    expect(performance.now() - started).toBeLessThan(500);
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

  it.each([
    ["substitution in the middle", "gospel", "gosbel", 1],
    ["first letter dropped", "gospel", "ospel", 1],
    ["last letter added", "gospel", "gospels", 1],
    ["two letters swapped", "gospel", "gopsel", 0],
    ["two edits", "gospel", "gasbel", 0],
  ])("one-edit rule: %s", (_case, heard, expected, score) => {
    expect(wordOverlap([heard], [expected])).toBe(score);
  });

  it("counts words in order only", () => {
    expect(wordOverlap(["middle", "classes"], ["classes", "middle"])).toBeLessThan(1);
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

  it("abstains on Whisper loops: repeated words are one word", () => {
    const cues = [cue("1", 0, 8000, "you you you know you said you would")];
    const result = matchTranscript("You. You. You. You.", cues, [0, 60_000], options);
    expect(result.mediaStartMs).toBeNull();
  });

  it("accepts a best score exactly at minScore", () => {
    const cues = [cue("1", 0, 4000, "alpha bravo")];
    // heard weights: alpha 5, bravo 5, charlie 6, kilo 4 → matched 10 of 20.
    const result = matchTranscript("alpha bravo charlie kilo", cues, [0, 60_000], options);
    expect(result.score).toBe(0.5);
    expect(result.mediaStartMs).toBe(0);
  });

  it("abstains on a tie: starts 2 s apart share the same cues", () => {
    const heard = "glad to welcome his gospel";
    const result = matchTranscript(heard, CUES, [1000, 3000], options);
    expect(result.margin).toBe(0);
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
    expect(() => matchTranscript("a b c", CUES, [0], { windowMs: Number.NaN })).toThrow(RangeError);
    expect(() => matchTranscript("a b c", CUES, [0], { windowMs: 0 })).toThrow(RangeError);
  });
});
