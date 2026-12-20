import { readFileSync } from "node:fs";
import { join } from "node:path";
import { nativeTrackSchema } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import { pairNativeTrack } from "./pairing";
import { parseSubtitles } from "./parse";

const dir = join(import.meta.dirname, "..", "fixtures", "bilingual");
const read = (file: string) => parseSubtitles(readFileSync(join(dir, file), "utf8")).cues;
const info = { lang: "es", source: { provider: "manual", ref: "x.srt" } };

describe("pairNativeTrack", () => {
  it("returns a stored-shape track that passes the schema, with offset and text copied", () => {
    const en = read("03-offset-extras.en.srt");
    const es = read("03-offset-extras.es.srt");
    const native = pairNativeTrack(en, es, info, 1);
    expect(nativeTrackSchema.safeParse(native).success).toBe(true);
    expect(Math.abs(native.offsetMs + 2400)).toBeLessThanOrEqual(250);
    const primaryIds = new Set(native.lines.flatMap((line) => line.primaryIds));
    expect(primaryIds.size).toBe(en.length);
    const texts = new Set(es.map((cue) => cue.text));
    for (const line of native.lines)
      for (const text of line.native) expect(texts.has(text)).toBe(true);
  });

  it("keeps markup as plain text and handles an empty native track", () => {
    const en = read("01-jitter.en.srt");
    const native = pairNativeTrack(
      en,
      [{ id: "1", startMs: 0, endMs: 900, text: "<b>x</b>" }],
      info,
      1,
    );
    expect(JSON.stringify(native)).toContain("<b>x</b>");
    expect(pairNativeTrack(en, [], info, 1).lines.every((line) => line.native.length === 0)).toBe(
      true,
    );
  });
});
