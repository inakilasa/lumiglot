import type { Cue } from "@lumiglot/core";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parseSubtitles } from "./parse";
import { serializeSrt, serializeVtt } from "./serialize";

const MAX_MS = 100 * 60 * 60 * 1000 - 60_001; // stays below 100 h after adding a duration

// Text as the parser returns it: trimmed lines, single spaces, no markup characters.
const line = fc.stringMatching(/^[A-Za-z0-9,.!?'"-]+(?: [A-Za-z0-9,.!?'"-]+){0,6}$/, {
  maxLength: 60,
});
const cueText = fc.array(line, { minLength: 1, maxLength: 3 }).map((lines) => lines.join("\n"));

const cues = fc
  .array(
    fc.record({
      startMs: fc.integer({ min: 0, max: MAX_MS }),
      durationMs: fc.integer({ min: 0, max: 60_000 }),
      text: cueText,
    }),
    { minLength: 1, maxLength: 30 },
  )
  .map((drafts): Cue[] =>
    drafts
      .sort((a, b) => a.startMs - b.startMs)
      .map((d, i) => ({
        id: String(i + 1),
        startMs: d.startMs,
        endMs: d.startMs + d.durationMs,
        text: d.text,
      })),
  );

// Random input biased towards the tokens the parser reacts to.
const subtitleLikeNoise = fc
  .array(
    fc.oneof(
      fc.constantFrom("-->", "00:00:01,000", "01:02.5", "1", "\n", "\r\n", "\n\n", " ", "<", ">"),
      fc.constantFrom("{\\", "}", "&amp;", "WEBVTT", "NOTE", "\uFEFF", "99:99:99,999", ":"),
      fc.string({ unit: "binary", maxLength: 8 }),
    ),
    { maxLength: 200 },
  )
  .map((parts) => parts.join(""));

describe("round-trip (property-based)", () => {
  it("parse(serializeSrt(cues)) equals cues", async () => {
    await fc.assert(
      fc.property(cues, (input) => {
        const parsed = parseSubtitles(serializeSrt(input));
        expect(parsed.format).toBe("srt");
        expect(parsed.cues).toEqual(input);
      }),
    );
  });

  it("parse(serializeVtt(cues)) equals cues", async () => {
    await fc.assert(
      fc.property(cues, (input) => {
        const parsed = parseSubtitles(serializeVtt(input));
        expect(parsed.format).toBe("vtt");
        expect(parsed.cues).toEqual(input);
      }),
    );
  });

  it.each([serializeSrt, serializeVtt])("%o escapes markup characters", (serialize) => {
    const input: Cue[] = [
      { id: "1", startMs: 0, endMs: 1000, text: "x < y and y > z &amp; Tom & Jerry" },
    ];
    expect(parseSubtitles(serialize(input)).cues).toEqual(input);
  });

  it.each([serializeSrt, serializeVtt])(
    "%o keeps text with blank lines or arrows in one cue",
    (serialize) => {
      const input: Cue[] = [
        { id: "1", startMs: 0, endMs: 1000, text: "first\n\n00:00:05,000 --> 00:00:06,000\nlast" },
        { id: "2", startMs: 2000, endMs: 3000, text: "next" },
      ];
      expect(parseSubtitles(serialize(input)).cues.map((cue) => cue.text)).toEqual([
        "first\n00:00:05,000 -> 00:00:06,000\nlast",
        "next",
      ]);
    },
  );

  it("never throws anything but SubtitleParseError on arbitrary input", async () => {
    await fc.assert(
      fc.property(subtitleLikeNoise, (input) => {
        try {
          parseSubtitles(input);
        } catch (error) {
          expect((error as Error).name).toBe("SubtitleParseError");
        }
      }),
    );
  });
});
