import type { Cue } from "@lumiglot/core";
import fc from "fast-check";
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

describe("round-trip (property-based)", () => {
  it("parse(serializeSrt(cues)) equals cues", () => {
    fc.assert(
      fc.property(cues, (input) => {
        const parsed = parseSubtitles(serializeSrt(input));
        expect(parsed.format).toBe("srt");
        expect(parsed.cues).toEqual(input);
      }),
    );
  });

  it("parse(serializeVtt(cues)) equals cues", () => {
    fc.assert(
      fc.property(cues, (input) => {
        const parsed = parseSubtitles(serializeVtt(input));
        expect(parsed.format).toBe("vtt");
        expect(parsed.cues).toEqual(input);
      }),
    );
  });

  it("VTT escapes markup characters so they survive as text", () => {
    const input: Cue[] = [{ id: "1", startMs: 0, endMs: 1000, text: "Tom & Jerry <3 > 2" }];
    expect(parseSubtitles(serializeVtt(input)).cues).toEqual(input);
  });

  it("never throws anything but SubtitleParseError on arbitrary input", () => {
    fc.assert(
      fc.property(fc.string({ unit: "binary", maxLength: 500 }), (input) => {
        try {
          parseSubtitles(input);
        } catch (error) {
          expect((error as Error).name).toBe("SubtitleParseError");
        }
      }),
    );
  });
});
