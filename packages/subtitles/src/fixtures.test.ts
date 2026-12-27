import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseSubtitles } from "./parse";

const dir = join(import.meta.dirname, "..", "fixtures", "malformed");
const parseFixture = (name: string) => parseSubtitles(readFileSync(join(dir, name), "utf8"));
const texts = (name: string) => parseFixture(name).cues.map((cue) => cue.text);

describe("real-world malformed fixtures", () => {
  it("01 BOM + CRLF", () => {
    const { format, cues } = parseFixture("01-bom-crlf.srt");
    expect(format).toBe("srt");
    expect(cues[0]).toEqual({
      id: "1",
      startMs: 1000,
      endMs: 2500,
      text: "Where did you put the keys?",
    });
    expect(cues).toHaveLength(2);
  });

  it("02 bad numbering", () => {
    expect(texts("02-bad-numbering.srt")).toEqual([
      "First line.",
      "Second line.",
      "Third line, no number.",
      "Fourth line, bogus number.",
    ]);
  });

  it("03 missing blank lines", () => {
    expect(texts("03-missing-blank-lines.srt")).toEqual([
      "We're late again.",
      "Blame the traffic.\nAnd the rain.",
      "Fine.",
    ]);
  });

  it("03b a numeric last line before an unseparated cue is read as an index (known ambiguity)", () => {
    const input =
      "1\n00:00:01,000 --> 00:00:02,000\nThe year was\n1984\n00:00:03,000 --> 00:00:04,000\nNext\n";
    expect(parseSubtitles(input).cues.map((cue) => cue.text)).toEqual(["The year was", "Next"]);
  });

  it("04 extra blank lines and whitespace", () => {
    expect(texts("04-extra-blank-lines.srt")).toEqual(["Too much space.", "Indented text here."]);
  });

  it("05 styling tags and entities", () => {
    expect(texts("05-styling-tags.srt")).toEqual([
      "Whispering now.",
      "Yellow and bold",
      "Top of the screen",
      "Fish & chips <3",
    ]);
  });

  it("06 dot milliseconds, short fractions, odd arrows", () => {
    const { cues } = parseFixture("06-dot-ms-and-arrows.srt");
    expect(cues.map((c) => [c.startMs, c.endMs])).toEqual([
      [1000, 2000],
      [2500, 3250],
      [4000, 5000],
    ]);
  });

  it("07 lone CR line endings", () => {
    expect(texts("07-lone-cr.srt")).toEqual(["Old Mac line endings.", "Still readable."]);
  });

  it("08 unsorted, inverted, empty and impossible cues", () => {
    const { cues } = parseFixture("08-unsorted-invalid.srt");
    expect(cues.map((c) => [c.id, c.text])).toEqual([
      ["1", "Comes first."],
      ["2", "Comes second."],
    ]);
  });

  it("09 VTT header, NOTE, STYLE, ids, settings, MM:SS timestamps", () => {
    const { format, cues } = parseFixture("09-header-notes-settings.vtt");
    expect(format).toBe("vtt");
    expect(cues.map((c) => [c.startMs, c.endMs, c.text])).toEqual([
      [1000, 2000, "Short timestamps."],
      [2500, 4000, "With settings."],
    ]);
  });

  it("10 VTT voice, class and karaoke tags", () => {
    expect(texts("10-voice-and-karaoke.vtt")).toEqual([
      "Let's go now.",
      "One two three",
      "Tom & Jerry",
    ]);
  });

  it("11 VTT with UTF-8 BOM and CRLF line endings", () => {
    const { format, cues } = parseFixture("11-vtt-bom-crlf.vtt");
    expect(format).toBe("vtt");
    expect(cues.map((c) => [c.startMs, c.endMs, c.text])).toEqual([
      [1000, 2000, "Morning coffee tastes great."],
      [3000, 4500, "Time to head outside."],
    ]);
    for (const cue of cues) {
      expect(cue.text).not.toContain("\r");
    }
  });
});
