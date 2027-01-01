import { parseSubtitles } from "@lumiglot/subtitles";
import { describe, expect, it } from "vitest";
import { sampleSrt } from "./sample";

describe("the built-in example", () => {
  it("parses as two aligned tracks of twelve lines", () => {
    const en = parseSubtitles(sampleSrt("en")).cues;
    const es = parseSubtitles(sampleSrt("es")).cues;
    expect(en).toHaveLength(12);
    expect(es.map((c) => c.startMs)).toEqual(en.map((c) => c.startMs));
    const fr = parseSubtitles(sampleSrt("fr")).cues;
    expect(fr.map((c) => c.startMs)).toEqual(en.map((c) => c.startMs));
    expect(fr.every((c) => c.text !== "")).toBe(true);
    expect(en[7]?.text).toBe("I'd rather walk than wait for a bus that never shows up.");
  });
});
