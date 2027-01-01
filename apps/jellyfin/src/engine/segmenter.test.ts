import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { installSegmenter, splitWords } from "./segmenter";

const LINES = [
  "- Don't you 'dare' touch the lighthouse-keeper's lamp!",
  "It’s 3.14, or 1,000… isn't it? I'm sure.",
  "<i>Café</i> naïve ♪ la-la ♪",
  "Mr. O'Neill said: \"Rock 'n' roll\"",
  "",
];

const words = (
  parts: Iterable<{ segment: string; index: number; isWordLike?: boolean | undefined }>,
) =>
  Array.from(parts)
    .filter((part) => part.isWordLike)
    .map((part) => [part.segment, part.index]);

describe("splitWords", () => {
  it("finds the same English words as Intl.Segmenter", () => {
    const real = new Intl.Segmenter("en", { granularity: "word" });
    for (const line of LINES) expect(words(splitWords(line))).toEqual(words(real.segment(line)));
  });

  it("agrees on every word of the subtitle fixtures", () => {
    const real = new Intl.Segmenter("en", { granularity: "word" });
    const path = `${import.meta.dirname}/../../../../data/en/frequency-25k.txt`;
    for (const word of readFileSync(path, "utf8").split("\n").slice(0, 5_000)) {
      expect(words(splitWords(word))).toEqual(words(real.segment(word)));
    }
  });

  it("gives French the same words as Intl.Segmenter", () => {
    const real = new Intl.Segmenter("fr", { granularity: "word" });
    const path = `${import.meta.dirname}/../../../../data/fr/frequency-25k.txt`;
    const list = readFileSync(path, "utf8").split("\n").slice(0, 5_000);
    for (const line of [...list, "Qu’est-ce que c’est ? « L'œuvre »… Va-t'en !"]) {
      expect(words(splitWords(line))).toEqual(words(real.segment(line)));
    }
  });

  it("gives Italian the same words as Intl.Segmenter", () => {
    const real = new Intl.Segmenter("it", { granularity: "word" });
    const path = `${import.meta.dirname}/../../../../data/it/frequency-25k.txt`;
    const list = readFileSync(path, "utf8").split("\n").slice(0, 5_000);
    for (const line of [...list, "Dov’è l'uomo? C'è un po' di tutto… 'Sto tizio, va' via!"]) {
      expect(words(splitWords(line))).toEqual(words(real.segment(line)));
    }
  });

  it("gives Spanish the same words as Intl.Segmenter", () => {
    const real = new Intl.Segmenter("es", { granularity: "word" });
    const path = `${import.meta.dirname}/../../../../data/es/frequency-25k.txt`;
    const list = readFileSync(path, "utf8").split("\n").slice(0, 5_000);
    for (const line of [...list, "¿Qué pasó? ¡Dímelo… pa' que lo sepa, «güey»!"]) {
      expect(words(splitWords(line))).toEqual(words(real.segment(line)));
    }
  });

  it("gives the line back when joined", () => {
    for (const line of LINES)
      expect(
        splitWords(line)
          .map((p) => p.segment)
          .join(""),
      ).toBe(line);
  });
});

describe("installSegmenter", () => {
  it("fills the gap only where there is one", () => {
    const bare: { Intl?: object } = {};
    installSegmenter(bare);
    expect(bare.Intl).toHaveProperty("Segmenter");
    const native = { Intl: { Segmenter: Intl.Segmenter } };
    installSegmenter(native);
    expect(native.Intl.Segmenter).toBe(Intl.Segmenter);
  });
});
