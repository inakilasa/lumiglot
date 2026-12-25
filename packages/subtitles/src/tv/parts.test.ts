import type { Cue } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import { buildTvCues, type TvGroup } from "./build";
import { LINE_CHARS, MAX_LINES, MAX_LINES_WORDS_ONLY, splitPieces } from "./layout";

const cue = (startMs: number, endMs: number, text: string): Cue => ({
  id: "1",
  startMs,
  endMs,
  text,
});
const group = (c: Cue, native: string[] = []): TvGroup => ({ cues: [c], native });
const lines = (c: Cue) => c.text.split("\n");

const LONG_EN =
  "He was reluctant to abandon the ancient, crumbling harbour before the storm arrived.";
const LONG_ES =
  "Se resistía a abandonar el viejo puerto en ruinas antes de que llegara la tormenta.";

describe("splitPieces", () => {
  it("cuts near punctuation and keeps every word", () => {
    const pieces = splitPieces(LONG_EN, 2);
    expect(pieces).toHaveLength(2);
    expect(pieces[0]).toMatch(/ancient,$/);
    expect(pieces.join(" ")).toBe(LONG_EN);
  });
  it("gives fewer pieces when there are fewer words", () => {
    expect(splitPieces("one two", 5)).toEqual(["one", "two"]);
  });
});

describe("dual cues keep each translation with its original", () => {
  it("fits 2 + 2 lines in one cue", () => {
    const out = buildTvCues({
      kind: "dual",
      groups: [group(cue(0, 4000, LONG_EN.slice(0, 60)), [LONG_ES.slice(0, 60)])],
    });
    expect(out).toHaveLength(1);
    expect(lines(out[0] as Cue).length).toBeLessThanOrEqual(MAX_LINES);
  });

  it("splits both languages in parallel when it does not fit (example cue 4-5)", () => {
    const out = buildTvCues({
      kind: "dual",
      groups: [group(cue(10500, 14000, LONG_EN), [LONG_ES])],
    });
    expect(out.length).toBeGreaterThan(1);
    const originals: string[] = [];
    for (const c of out) {
      const ls = lines(c);
      expect(ls.length).toBeLessThanOrEqual(MAX_LINES);
      expect(ls.every((l) => l.length <= LINE_CHARS)).toBe(true);
      // every part starts with English (original) and has Spanish after it
      expect(ls[0]).toMatch(/[a-z]/);
      expect(c.text).toMatch(/\b(el|de|se|que|en|viejo|ruinas|puerto|tormenta|resistía)\b/i);
      originals.push(ls.filter((l) => /^[A-Za-z]/.test(l) && !/ (de|el|que) /.test(l)).join(" "));
    }
    expect(
      out
        .map((c) => c.text)
        .join(" ")
        .replace(/\s+/g, " "),
    ).toContain("harbour");
    // the original does not leave before its end
    expect(out.at(-1)?.endMs).toBeGreaterThanOrEqual(14000);
    expect(out[0]?.startMs).toBe(10500);
  });

  it("never shows a translation without its original", () => {
    const out = buildTvCues({ kind: "dual", groups: [group(cue(0, 6000, LONG_EN), [LONG_ES])] });
    for (const c of out) expect(lines(c)[0]).toMatch(/[A-Za-z]/);
    expect(out.every((c) => !/^Se resist|^el viejo/i.test(c.text))).toBe(true);
  });
});

describe("hints stay with their own line", () => {
  const glosses = (speech: string) =>
    [
      { surface: "reluctant", gloss: "renitente, renuente, reticente" },
      { surface: "crumbling", gloss: "desmigajar, desmenuzar" },
    ].filter((g) => speech.includes(g.surface));

  it("example cue 2: hints never come without their line, nor later", () => {
    const text = "The meticulous lighthouse keeper will vanquish them.";
    const out = buildTvCues({
      kind: "originalPlusWords",
      groups: [group(cue(1000, 4000, text))],
      glosses: () => [
        { surface: "meticulous", gloss: "meticuloso, minucioso, escrupuloso" },
        { surface: "lighthouse", gloss: "faro" },
        { surface: "keeper", gloss: "guardián, custodio, guardiana" },
        { surface: "vanquish", gloss: "vencer" },
      ],
    });
    for (const c of out) {
      expect(lines(c).length).toBeLessThanOrEqual(MAX_LINES);
      expect(c.text).toMatch(/[A-Z]?[a-z]+ [a-z]+ [a-z]+/); // some original text is in every part
    }
    const joined = out.map((c) => c.text).join("\n");
    expect(out[0]?.text.startsWith("The meticulous")).toBe(true);
    // at most 2 meanings per word when there are several words
    expect(joined).not.toContain("escrupuloso");
    expect(joined).not.toContain("guardiana");
    expect(out.at(-1)?.endMs).toBeGreaterThanOrEqual(4000);
  });

  it("puts each hint in the part whose original contains the word", () => {
    const out = buildTvCues({
      kind: "originalPlusWords",
      groups: [group(cue(0, 8000, LONG_EN))],
      glosses,
    });
    for (const c of out) {
      if (c.text.includes("crumbling =")) expect(c.text).toMatch(/crumbling,? /);
      if (c.text.includes("reluctant =")) expect(c.text).toContain("reluctant to");
    }
    expect(out.map((c) => c.text).join("\n")).toContain("crumbling =");
    expect(out.map((c) => c.text).join("\n")).toContain("reluctant =");
  });

  it("compacts hints on one line with a dot when they fit, and drops the last when they do not", () => {
    const compact = buildTvCues({
      kind: "originalPlusWords",
      groups: [group(cue(0, 4000, "A fig and a pear"))],
      glosses: () => [
        { surface: "fig", gloss: "higo" },
        { surface: "pear", gloss: "pera" },
      ],
    });
    expect(compact[0]?.text).toBe("A fig and a pear\nfig = higo · pear = pera");
    const crowded = buildTvCues({
      kind: "originalPlusWords",
      groups: [group(cue(0, 4000, "Seventeen characters per second is what we ought to follow."))],
      glosses: () => [
        { surface: "characters", gloss: "caracteres, personajes" },
        { surface: "ought", gloss: "deber" },
        { surface: "follow", gloss: "seguir" },
      ],
    });
    expect(crowded).toHaveLength(1);
    expect(lines(crowded[0] as Cue).length).toBeLessThanOrEqual(MAX_LINES);
  });

  it("words only keeps to 3 lines in one cue, dropping the last words", () => {
    const out = buildTvCues({
      kind: "wordsOnly",
      groups: [group(cue(0, 3000, "x"))],
      glosses: () =>
        ["alpha", "bravo", "charlie", "delta"].map((s) => ({
          surface: `${s}${s}${s}`,
          gloss: "una cosa larga, otra cosa larga, tercera cosa",
        })),
    });
    expect(out).toHaveLength(1);
    expect(lines(out[0] as Cue).length).toBeLessThanOrEqual(MAX_LINES_WORDS_ONLY);
  });
});

describe("the two reviewed examples", () => {
  const items = [
    ["meticulous", "meticuloso, minucioso"],
    ["lighthouse", "faro"],
    ["keeper", "guardián, custodio"],
    ["vanquish", "vencer"],
  ].map(([surface, gloss]) => ({ surface: surface as string, gloss: gloss as string }));

  it("hints sit with the half of the line that holds the word", () => {
    const out = buildTvCues({
      kind: "originalPlusWords",
      groups: [group(cue(1000, 4000, "The meticulous lighthouse keeper will vanquish them."))],
      glosses: () => items,
    });
    expect(out.map((c) => c.text)).toEqual([
      "The meticulous lighthouse\nmeticulous = meticuloso, minucioso\nlighthouse = faro",
      "keeper will vanquish them.\nkeeper = guardián, custodio\nvanquish = vencer",
    ]);
  });

  it("dual: each part has its piece of the original and of the translation", () => {
    const out = buildTvCues({
      kind: "dual",
      groups: [group(cue(10500, 14000, LONG_EN), [LONG_ES])],
    });
    expect(out).toHaveLength(2);
    expect(out[0]?.text).toBe(
      "He was reluctant to abandon the ancient,\nSe resistía a abandonar el viejo puerto en",
    );
    expect(out[1]?.text).toContain("crumbling harbour before the storm\narrived.\nruinas");
  });
});

describe("hard cases", () => {
  it("a one-word original with a long translation stays within 4 lines", () => {
    const out = buildTvCues({
      kind: "dual",
      groups: [
        group(cue(0, 3000, "Yes."), ["Sí, claro que sí, por supuesto que sí. ".repeat(8).trim()]),
      ],
    });
    for (const c of out) expect(lines(c).length).toBeLessThanOrEqual(MAX_LINES);
    expect(out[0]?.text.startsWith("Yes.")).toBe(true);
  });

  it("a hint is matched by whole words: 'is' is not 'this'", () => {
    const out = buildTvCues({
      kind: "originalPlusWords",
      groups: [group(cue(0, 4000, "Look at this. Anything is possible."))],
      glosses: () => [{ surface: "is", gloss: "es" }],
    });
    expect(out.map((c) => c.text).join("\n")).toContain("is = es");
    const withHint = out.find((c) => c.text.includes("is = es"));
    expect(withHint?.text).toContain("Anything is");
  });

  it("a hint whose word is not in the line is dropped, never put elsewhere", () => {
    const out = buildTvCues({
      kind: "originalPlusWords",
      groups: [group(cue(0, 3000, "Just a plain line"))],
      glosses: () => [{ surface: "ghost", gloss: "fantasma" }],
    });
    expect(out[0]?.text).toBe("Just a plain line");
  });

  it("two overlapping cues that cannot share a screen follow one another", () => {
    const out = buildTvCues({
      kind: "dual",
      groups: [
        group(cue(0, 3000, "Hello there"), ["Hola"]),
        group(cue(100, 9000, LONG_EN), [LONG_ES]),
      ],
    });
    for (let i = 1; i < out.length; i++) {
      expect(out[i]?.startMs).toBeGreaterThanOrEqual(out[i - 1]?.endMs ?? 0);
    }
    expect(out[0]?.text).toBe("Hello there\nHola");
    expect(out[0]?.endMs).toBeGreaterThanOrEqual(3000);
  });

  it("3,000 cues of 300 characters stay fast and within 4 lines", () => {
    const long = "word ".repeat(60).trim();
    const groups = Array.from({ length: 3000 }, (_, i) =>
      group(cue(i * 20000, i * 20000 + 15000, long), [long]),
    );
    const t0 = performance.now();
    const out = buildTvCues({ kind: "dual", groups });
    expect(performance.now() - t0).toBeLessThan(2000);
    for (const c of out) expect(lines(c).length).toBeLessThanOrEqual(MAX_LINES);
  });
});
