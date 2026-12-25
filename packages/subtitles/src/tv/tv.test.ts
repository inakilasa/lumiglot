import type { Cue } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import { parseSubtitles } from "../parse";
import { offsetTimeMap } from "../timing";
import { buildTvCues, MAX_WORDS_PER_CUE, type TvGroup } from "./build";
import { languageSuffix, safeTitle, suggestFileName } from "./filename";
import { LINE_CHARS, MAX_LINES, wrapText, wrapUnits } from "./layout";
import { isNonSpeech, sanitizeLine, spokenText } from "./sanitize";
import { serializeTvSrt } from "./srt";

const cue = (id: number, startMs: number, endMs: number, text: string): Cue => ({
  id: String(id),
  startMs,
  endMs,
  text,
});
const single = (c: Cue, native: string[] = []): TvGroup => ({ cues: [c], native });

function roundTrips(cues: Cue[]) {
  const parsed = parseSubtitles(serializeTvSrt(cues)).cues;
  expect(parsed.map(({ startMs, endMs, text }) => ({ startMs, endMs, text }))).toEqual(
    cues.map(({ startMs, endMs, text }) => ({ startMs, endMs, text })),
  );
}

function expectTvShape(cues: Cue[]) {
  cues.forEach((c, i) => {
    const lines = c.text.split("\n");
    expect(lines.length).toBeLessThanOrEqual(MAX_LINES);
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(LINE_CHARS);
    expect(c.endMs).toBeGreaterThan(c.startMs);
    const next = cues[i + 1];
    if (next) expect(next.startMs).toBeGreaterThanOrEqual(c.endMs);
  });
}

describe("sanitize", () => {
  it("removes tags, timing arrows, controls and entity starts", () => {
    expect(sanitizeLine("<b>Hi</b> {\\an8}there\u0000 --> x")).toBe("Hi there → x");
    expect(sanitizeLine("a < b > c")).toBe("a c");
    expect(sanitizeLine("\u202eevil\u2066")).toBe("evil");
    expect(sanitizeLine("&lt;b&gt;")).not.toContain("&lt;");
    expect(sanitizeLine("a\u061c\u200f\u{E0041}b")).toBe("ab");
    expect(sanitizeLine("Tom & Jerry")).toBe("Tom & Jerry");
  });
  it("tells speech from marks", () => {
    expect(isNonSpeech("♪ la la ♪")).toBe(true);
    expect(isNonSpeech("[DOOR SLAMS]")).toBe(true);
    expect(isNonSpeech("- (sighs)")).toBe(true);
    expect(isNonSpeech("- Hello")).toBe(false);
    expect(spokenText("JOHN: He (laughs) left")).toBe("He left");
    expect(spokenText("- Run away")).toBe("Run away");
  });
});

describe("layout", () => {
  it("wraps at the line limit and keeps every word", () => {
    const text = "word ".repeat(30).trim();
    const lines = wrapText(text);
    expect(lines.every((l) => l.length <= LINE_CHARS)).toBe(true);
    expect(lines.join(" ")).toBe(text);
    expect(wrapText("x".repeat(100)).every((l) => l.length <= LINE_CHARS)).toBe(true);
  });
});

describe("wrapUnits", () => {
  it("never cuts an emoji in half", () => {
    const lines = wrapText("🎬".repeat(60));
    expect(lines.join("")).toBe("🎬".repeat(60));
    expect(lines.every((l) => !/[\ud800-\udbff]$/.test(l))).toBe(true);
  });
  it("keeps units together and breaks an over-long unit at its own spaces", () => {
    const long = `crumbling = ${"desmenuzar, ".repeat(5).trim()}`;
    const lines = wrapUnits(["a = b", long, "c = d"], LINE_CHARS, " · ");
    expect(lines[0]).toBe("a = b");
    expect(lines.every((l) => l.length <= LINE_CHARS)).toBe(true);
    expect(lines.join("\n")).toContain("crumbling = desmenuzar,");
    expect(lines.join(" ")).not.toMatch(/crumbling · =/);
  });
});

describe("buildTvCues dual", () => {
  it("shows the original and the translation together", () => {
    const out = buildTvCues({
      kind: "dual",
      groups: [single(cue(1, 1000, 3000, "Hello"), ["Hola"])],
    });
    expect(out).toHaveLength(1);
    expect(out[0]?.text).toBe("Hello\nHola");
    roundTrips(out);
  });

  it("joins a group of cues with its native lines even when they do not line up", () => {
    const group: TvGroup = {
      cues: [cue(1, 1000, 2000, "Come on,"), cue(2, 2100, 3500, "let's go!")],
      native: ["Venga, vámonos."],
    };
    const out = buildTvCues({ kind: "dual", groups: [group] });
    expect(out[0]?.startMs).toBe(1000);
    expect(out[0]?.text).toContain("Venga");
    expectTvShape(out);
  });

  it("splits long text into pages of at most 3 lines without losing text", () => {
    const long = "palabra ".repeat(30).trim();
    const out = buildTvCues({ kind: "dual", groups: [single(cue(1, 0, 4000, long), [long])] });
    expect(out.length).toBeGreaterThan(1);
    expectTvShape(out);
    expect(
      out
        .map((c) => c.text)
        .join(" ")
        .replace(/\s+/g, " ")
        .split("palabra").length - 1,
    ).toBe(60);
  });

  it("never overlaps cues: long overlaps trim, short ones merge", () => {
    const out = buildTvCues({
      kind: "dual",
      groups: [
        single(cue(1, 0, 5000, "First")),
        single(cue(2, 2000, 6000, "Second")),
        single(cue(3, 2100, 6500, "Third")),
      ],
    });
    expectTvShape(out);
    expect(out[0]?.endMs).toBeLessThanOrEqual(2000);
    expect(out.some((c) => c.text.includes("Second") && c.text.includes("Third"))).toBe(true);
  });

  it("stretches short cues for reading but not into the next cue", () => {
    const out = buildTvCues({
      kind: "dual",
      groups: [
        single(cue(1, 0, 300, "A fairly long line that needs time to read")),
        single(cue(2, 2000, 3000, "Next")),
      ],
    });
    expect(out[0]?.endMs).toBe(2000);
  });

  it("keeps music and speaker marks of the original", () => {
    const out = buildTvCues({
      kind: "dual",
      groups: [single(cue(1, 0, 2000, "♪ la la ♪\n- JOHN: Hi"), ["♪ la ♪"])],
    });
    expect(out[0]?.text).toContain("♪ la la ♪");
    expect(out[0]?.text).toContain("- JOHN: Hi");
  });

  it("applies a time correction and drops what ends before 0", () => {
    const groups = [single(cue(1, 500, 900, "Gone")), single(cue(2, 5000, 7000, "Kept"))];
    const out = buildTvCues({ kind: "dual", groups, timeMap: offsetTimeMap(-2000) });
    expect(out.map((c) => c.text)).toEqual(["Kept"]);
    expect(out[0]?.startMs).toBe(3000);
  });

  it("is safe against hostile text and survives a round trip", () => {
    const evil = "Line\n\n1\n00:00:01,000 --> 00:00:02,000\n<script>x</script>&amp; \u0007";
    const out = buildTvCues({ kind: "dual", groups: [single(cue(1, 1000, 4000, evil), [evil])] });
    const text = serializeTvSrt(out);
    expect(text).not.toContain("<");
    expect(text.split("-->").length - 1).toBe(out.length);
    roundTrips(out);
  });

  it("handles 3,000 cues in well under a second", () => {
    const groups = Array.from({ length: 3000 }, (_, i) =>
      single(cue(i, i * 2000, i * 2000 + 1800, `Line number ${i} of the film`), [`Línea ${i}`]),
    );
    const t0 = performance.now();
    const out = buildTvCues({ kind: "dual", groups });
    const text = serializeTvSrt(out);
    expect(performance.now() - t0).toBeLessThan(1000);
    expect(parseSubtitles(text).cues).toHaveLength(3000);
  });
});

describe("buildTvCues hard words", () => {
  const glosses = (speech: string) =>
    speech.includes("apple")
      ? [
          { surface: "apple", gloss: "manzana" },
          { surface: "pear", gloss: "pera" },
          { surface: "plum", gloss: "ciruela" },
          { surface: "fig", gloss: "higo" },
          { surface: "kiwi", gloss: "kiwi" },
        ]
      : [];

  it("adds the hard words under the original and only for lines that have some", () => {
    const groups = [
      single(cue(1, 0, 3000, "An apple, a pear")),
      single(cue(2, 4000, 6000, "Nothing")),
    ];
    const out = buildTvCues({ kind: "originalPlusWords", groups, glosses });
    expect(out).toHaveLength(2);
    expect(out[0]?.text).toContain("An apple, a pear\napple = manzana · pear = pera");
    expect(out[1]?.text).toBe("Nothing");
    expect((out[0]?.text.split("=").length ?? 0) - 1).toBeLessThanOrEqual(MAX_WORDS_PER_CUE);
    expectTvShape(out);
  });

  it("words only: cues only where there is something to show, and none for sound marks", () => {
    const groups = [
      single(cue(1, 0, 3000, "An apple")),
      single(cue(2, 4000, 6000, "Nothing")),
      single(cue(3, 7000, 8000, "[apple falls]")),
    ];
    const out = buildTvCues({ kind: "wordsOnly", groups, glosses });
    expect(out).toHaveLength(1);
    expect(out[0]?.text).not.toContain("An apple");
    roundTrips(out);
  });

  it("neutralises hostile glosses", () => {
    const out = buildTvCues({
      kind: "wordsOnly",
      groups: [single(cue(1, 0, 3000, "An apple"))],
      glosses: () => [{ surface: "a<b>", gloss: "x\n\n--> y" }],
    });
    roundTrips(out);
    expect(out[0]?.text).not.toContain("<");
  });
});

describe("file name", () => {
  it("is sanitised and shaped for Jellyfin and Kodi", () => {
    expect(suggestFileName("The Matrix (1999)", "en-US")).toBe("The Matrix (1999).en.srt");
    expect(safeTitle("../../etc/passwd")).toBe("etc passwd");
    expect(safeTitle('a<b>:"c"|d?*')).toBe("a b c d");
    expect(safeTitle("CON")).toBe("CON_");
    expect(safeTitle("...")).toBe("subtitles");
    expect(safeTitle("x".repeat(300)).length).toBe(80);
    expect(languageSuffix("../x")).toBe("und");
    expect(safeTitle("CON.x")).toBe("CON.x_");
    expect(safeTitle("movie\u202etxt")).toBe("movie txt");
    expect(new TextEncoder().encode(safeTitle("🎬".repeat(80))).length).toBeLessThanOrEqual(200);
  });
});
