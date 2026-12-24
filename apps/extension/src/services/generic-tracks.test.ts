import { describe, expect, it } from "vitest";
import {
  chooseTracks,
  cueListKey,
  cuesFrom,
  plainCueText,
  primaryLanguage,
} from "./generic-tracks";

const track = (language: string, mode = "disabled", kind = "subtitles") => ({
  language,
  mode,
  kind,
});

describe("primaryLanguage", () => {
  it("keeps the first part, maps three-letter codes, drops unknowns", () => {
    expect(primaryLanguage("en-US")).toBe("en");
    expect(primaryLanguage("spa")).toBe("es");
    expect(primaryLanguage("und")).toBe("");
    expect(primaryLanguage("")).toBe("");
  });
});

describe("chooseTracks", () => {
  it("takes the other language as original and the learner's as second track", () => {
    const en = track("en");
    const es = track("es");
    expect(chooseTracks([es, en], "es")).toEqual({ original: en, native: es });
  });

  it("prefers the track the page shows, then the page's default", () => {
    const en = track("en");
    const fr = track("fr", "showing");
    const de = track("de");
    expect(chooseTracks([en, fr, de], "es").original).toBe(fr);
    expect(chooseTracks([en, de], "es", (t) => t === de).original).toBe(de);
  });

  it("a shown track in the learner's language does not become the original", () => {
    const es = track("es", "showing");
    const en = track("en");
    expect(chooseTracks([es, en], "es-ES")).toEqual({ original: en, native: es });
  });

  it("ignores metadata and chapters, and falls back to the only track there is", () => {
    const meta = track("en", "hidden", "metadata");
    const es = track("es");
    expect(chooseTracks([meta, es], "es")).toEqual({ original: es, native: null });
    expect(chooseTracks([], "es")).toEqual({ original: null, native: null });
  });

  it("old unlabelled tracks nobody shows are not loaded (subtitles turned off in Jellyfin)", () => {
    expect(chooseTracks([track("und"), track("")], "es")).toEqual({ original: null, native: null });
  });

  it("an unknown language (Jellyfin's 'und' track) is the original", () => {
    const und = track("und", "showing");
    expect(chooseTracks([und], "es")).toEqual({ original: und, native: null });
  });
});

describe("cue text", () => {
  it("drops WebVTT and HTML tags, ASS overrides and decodes entities, never keeps markup", () => {
    expect(plainCueText("<v Bob><i>Hi</i> &amp; <00:01.000>bye</v>")).toBe("Hi & bye");
    expect(plainCueText("{\\an8}Top<br>line two")).toBe("Top\nline two");
    expect(plainCueText("&lt;script&gt;x&lt;/script&gt;")).toBe("<script>x</script>");
    expect(plainCueText("a\u202Eb")).toBe("a b");
  });

  it("drops nested tags in one pass and keeps an unclosed < as text", () => {
    expect(plainCueText("<scr<b>ipt>Hi")).toBe("ipt>Hi");
    expect(plainCueText("I <b>said</b> 3 < 4")).toBe("I said 3 < 4");
    expect(plainCueText("<".repeat(5000)).length).toBeLessThanOrEqual(300);
  });

  it("caps lines and length", () => {
    const text = plainCueText(Array.from({ length: 9 }, () => "x".repeat(500)).join("\n"));
    expect(text.split("\n")).toHaveLength(4);
    expect(text.split("\n")[0]).toHaveLength(300);
  });
});

describe("cuesFrom", () => {
  it("validates, sorts and converts to milliseconds; skips cues without text", () => {
    const list = [
      { startTime: 2, endTime: 3, text: "second" },
      { startTime: 0.5, endTime: 1.25, text: "<b>first</b>" },
      { startTime: Number.NaN, endTime: 1, text: "bad" },
      { startTime: 4, endTime: 5 },
      { startTime: 6, endTime: 5, text: "backwards" },
    ];
    expect(cuesFrom(list)).toEqual([
      { id: "t1", startMs: 500, endMs: 1250, text: "first" },
      { id: "t0", startMs: 2000, endMs: 3000, text: "second" },
    ]);
    expect(cuesFrom(null)).toEqual([]);
  });

  it("reads from an index on, for cues appended later", () => {
    const list = [
      { startTime: 0, endTime: 1, text: "a" },
      { startTime: 1, endTime: 2, text: "b" },
    ];
    expect(cuesFrom(list, 1)).toEqual([{ id: "t1", startMs: 1000, endMs: 2000, text: "b" }]);
  });

  it("the list key changes when cues are added", () => {
    const list = [{ startTime: 0, endTime: 1, text: "a" }];
    const before = cueListKey(list);
    list.push({ startTime: 1, endTime: 2, text: "b" });
    expect(cueListKey(list)).not.toBe(before);
  });
});
