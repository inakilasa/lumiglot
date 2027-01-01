import type { Cue } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import { parseDictionary } from "./dictionary/format";
import { englishPack } from "./en/pack";
import { parseFrequencyList } from "./frequency";
import { type KeyWordLearner, keyWords } from "./key-words";

const filler = Array.from({ length: 5000 }, (_, i) => `x${i}`);
const pack = englishPack(
  parseFrequencyList(
    ["the", "he", "it", ...filler, "ticket", "harbour", "storm", "show", "up"].join("\n"),
  ),
);
const entry = (gloss: string) => [["n", [gloss], []]];
const dictionary = parseDictionary(
  JSON.stringify({
    format: 1,
    entries: {
      storm: entry("tormenta"),
      harbour: entry("puerto"),
      ticket: entry("billete"),
      neo: entry("neo"),
      "show up": entry("aparecer"),
    },
  }),
);
const cues: Cue[] = [
  "The storm.",
  "He saw the harbour, Neo.",
  "The ticket.",
  "Harbour? The harbours!",
  "The zorgle.",
].map((text, i) => ({ id: `${i}`, startMs: i * 1000, endMs: i * 1000 + 900, text }));
const learner = (over: Partial<KeyWordLearner> = {}): KeyWordLearner => ({
  level: "A2",
  lexemes: new Map(),
  saved: new Set(),
  ...over,
});
const pick = (over: Partial<KeyWordLearner> = {}, size?: number) =>
  keyWords(cues, pack, dictionary, learner(over), size).map((word) => word.key);

describe("keyWords", () => {
  it("lists unknown words with a meaning in film order; no names, no words without an entry", () => {
    expect(pick()).toEqual(["storm", "harbour", "ticket"]);
  });
  it("prefers what is said in more lines, then what is more common", () => {
    expect(pick({}, 1)).toEqual(["harbour"]);
    expect(pick({}, 2)).toEqual(["harbour", "ticket"]);
  });
  it("counts lines and keeps the first one", () => {
    const [, harbour] = keyWords(cues, pack, dictionary, learner());
    expect(harbour).toMatchObject({ lines: 2, gloss: "puerto", cue: { id: "1" } });
  });
  it("leaves out known, ignored and saved words", () => {
    const lexemes = new Map([
      ["storm", { status: "known" }],
      ["ticket", { status: "ignored" }],
    ] as const);
    expect(pick({ lexemes })).toEqual(["harbour"]);
    expect(pick({ saved: new Set(["harbour", "storm"]) })).toEqual(["ticket"]);
  });
  it("includes a common word the learner is still learning", () => {
    const common = englishPack(parseFrequencyList("the\nstorm\n"));
    const one = cues.slice(0, 1);
    expect(keyWords(one, common, dictionary, learner())).toEqual([]);
    const lexemes = new Map([["storm", { status: "learning" }]] as const);
    expect(keyWords(one, common, dictionary, learner({ lexemes }))).toHaveLength(1);
  });
  it("leaves out an expression marked as known", () => {
    const line: Cue[] = [{ id: "a", startMs: 0, endMs: 1, text: "it never shows up" }];
    const keys = (lexemes: KeyWordLearner["lexemes"]) =>
      keyWords(line, pack, dictionary, learner({ lexemes })).map((word) => word.key);
    expect(keys(new Map())).toEqual(["show up"]);
    expect(keys(new Map([["show up", { status: "known" }]] as const))).toEqual([]);
  });
  it("adds expressions of easy words without taking the place of a word", () => {
    const easy = englishPack(parseFrequencyList("the\nshow\nup\nit\nnever"));
    const lines = ["it never shows up", "the storm", "the harbour"];
    const said = lines.map((text, i) => ({ id: `${i}`, startMs: i, endMs: i + 1, text }));
    const keys = (size: number, level: KeyWordLearner["level"]) =>
      keyWords(said, easy, dictionary, learner({ level }), size).map((word) => word.key);
    expect(keys(2, "B1")).toEqual(["show up", "storm", "harbour"]);
    expect(keys(1, "B1")).toHaveLength(2);
    expect(keys(2, "B2")).toEqual(["storm", "harbour"]);
  });
});
