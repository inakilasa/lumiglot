import { describe, expect, it } from "vitest";
import type { DictionarySense } from "./dictionary/format";
import { parseDictionary } from "./dictionary/format";
import { englishPack } from "./en/pack";
import { type CefrLevel, parseFrequencyList } from "./frequency";
import { type GlossaryItem, glossaryItems, pushGlossary, shortGloss } from "./glossary";

const pack = englishPack(parseFrequencyList("the\nhe\nturn\noff\nit\n"));
const dictionary = parseDictionary(
  JSON.stringify({
    format: 1,
    entries: {
      run: [["v", ["correr", "huir", "dirigir", "funcionar"], []]],
      turn: [["v", ["girar"], []]],
      "turn off": [["v", ["apagar"], []]],
      rabbit: [["n", [], ["a small animal"]]],
    },
  }),
);
const hard = (word: string) => !["the", "he", "it"].includes(word.toLowerCase());
const item = (key: string): GlossaryItem => ({ key, surface: key, gloss: key, kind: "word" });

describe("shortGloss", () => {
  it("leaves out meanings that are the word itself", () => {
    const senses: DictionarySense[] = [
      ["v", ["crumble", "desmigajar", "Crumbling", "desmenuzar"], []],
    ];
    expect(shortGloss(senses, ["crumble", "crumbling"])).toBe("desmigajar, desmenuzar");
    expect(shortGloss([["v", ["crumble"], ["to break"]]], ["crumble"])).toBe("to break");
  });

  it("keeps the first three distinct glosses", () => {
    expect(
      shortGloss([
        ["v", ["a", "b"], []],
        ["n", ["b", "c", "d"], []],
      ]),
    ).toBe("a, b, c");
  });
  it("falls back to the English definition", () => {
    expect(shortGloss([["n", [], ["a small animal"]]])).toBe("a small animal");
  });
});

describe("glossaryItems", () => {
  it("gives the verb's meaning for a verb form, the usual order otherwise", () => {
    const words = parseDictionary(
      JSON.stringify({
        format: 1,
        entries: {
          stretch: [
            ["n", ["estiramiento"], []],
            ["v", ["estirar"], []],
          ],
        },
      }),
    );
    const list = englishPack(parseFrequencyList("he\nstretch\n"));
    const gloss = (line: string) =>
      glossaryItems(line, list, words, (w) => w !== "he").map((i) => i.gloss);
    expect(gloss("he stretched")).toEqual(["estirar, estiramiento"]);
    expect(gloss("he stretch")).toEqual(["estiramiento, estirar"]);
  });

  it("lists hard words with a gloss, in reading order, by lemma", () => {
    const items = glossaryItems("He ran and ran, rabbit", pack, dictionary, hard);
    expect(items.map((i) => [i.key, i.surface])).toEqual([
      ["run", "ran"],
      ["rabbit", "rabbit"],
    ]);
    expect(items[0]?.gloss).toBe("correr, huir, dirigir");
  });
  it("skips words that are not hard or have no gloss", () => {
    expect(glossaryItems("He zorbed it", pack, dictionary, hard)).toEqual([]);
    expect(glossaryItems("He ran", pack, dictionary, () => false)).toEqual([]);
  });
  it("counts an expression as one item", () => {
    const items = glossaryItems("Turn it off", pack, dictionary, hard);
    expect(items.map((i) => [i.key, i.kind])).toEqual([["turn off", "expression"]]);
    expect(items[0]?.surface).toBe("Turn it off");
  });
  it("proposes an expression of easy words from the learner's level on", () => {
    const easy = (level?: CefrLevel) =>
      glossaryItems("He turned it off", pack, dictionary, () => false, level).map((i) => i.key);
    expect(easy()).toEqual([]);
    expect(easy("A1")).toEqual(["turn off"]);
    expect(easy("A2")).toEqual(["turn off"]);
    expect(easy("B1")).toEqual([]);
  });
  it("keeps a hard word in the middle of an expression", () => {
    const items = glossaryItems("Turn the rabbit off", pack, dictionary, hard, "A2");
    expect(items.map((i) => i.key)).toEqual(["turn off", "rabbit"]);
    expect(items[0]?.surface).toBe("Turn the rabbit off");
  });
});

describe("pushGlossary", () => {
  it("keeps the two newest, oldest out first", () => {
    const next = pushGlossary([item("a"), item("b")], [item("c")]);
    expect(next.map((i) => i.key)).toEqual(["b", "c"]);
  });
  it("keeps older words when a line adds nothing", () => {
    const current = [item("a")];
    expect(pushGlossary(current, [])).toBe(current);
  });
  it("moves a repeated word to newest instead of duplicating it", () => {
    const next = pushGlossary([item("a"), item("b")], [item("a")]);
    expect(next.map((i) => i.key)).toEqual(["b", "a"]);
  });
  it("only the last words of a long line survive", () => {
    const next = pushGlossary([], [item("a"), item("b"), item("c")]);
    expect(next.map((i) => i.key)).toEqual(["b", "c"]);
  });
});
