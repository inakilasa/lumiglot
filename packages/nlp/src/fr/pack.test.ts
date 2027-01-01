import { describe, expect, it } from "vitest";
import { glossaryItems } from "../glossary";
import { isAboveLevelByLemma } from "../level";
import { checkPack } from "../pack-contract";
import { buildPlacementItems, PSEUDO_WORDS_FR } from "../placement";
import { segmentLine, selectionText } from "../segment";
import { EXPRESSIONS, loadFrench, loadFrenchDictionary, SENTENCES } from "./fr.fixture";
import { parseLemmaTable } from "./lemma";
import { EXPRESSIONS_FR } from "./mwe-list";

const pack = loadFrench();
const dictionary = loadFrenchDictionary();

describe("French words", () => {
  it.each(SENTENCES)("%s", (line, expected) => {
    const words = pack.tokenize(line).map((token) => {
      const lemma = pack.lemma(token);
      return lemma === token.normal ? lemma : `${token.normal}>${lemma}`;
    });
    expect(words.join(" ")).toBe(expected);
  });

  it("passes the pack contract", () => {
    const lines = [...SENTENCES, ...EXPRESSIONS].map(([line]) => line);
    expect(checkPack(pack, lines)).toEqual([]);
  });

  it("gives the line back whole, and one word per tap", () => {
    const line = "« L'ami d'Anne‐Marie », dit-il ; qu’a‑t‑on vu ?";
    const parts = segmentLine(line, "fr-CA");
    expect(parts.map((p) => p.text).join("")).toBe(line);
    for (const part of parts) expect(line.startsWith(part.text, part.index)).toBe(true);
    expect(selectionText("J'ai vu l'homme.", "fr", 10, 10)).toEqual({
      text: "homme",
      kind: "word",
    });
    expect(segmentLine("l'homme", "en").map((p) => p.text)).toEqual(["l'homme"]);
  });

  it("marks words by level, by their dictionary form", () => {
    expect(isAboveLevelByLemma("allions", pack, "A1")).toBe(false);
    expect(isAboveLevelByLemma("empreintes", pack, "A1")).toBe(true);
    expect(isAboveLevelByLemma("l'", pack, "A1")).toBe(false);
  });

  it("skips odd lines of the table of forms", () => {
    const table = parseLemmaTable(`aller va vais\n\nvoir va\n${"x".repeat(70)} y\n`);
    expect([...table]).toEqual([
      ["va", "aller"],
      ["vais", "aller"],
    ]);
  });

  it("builds a level test with French words and French made-up words", () => {
    const words = ["été"];
    const items = buildPlacementItems(pack, words, 1);
    const fakes = items.filter((item) => item.rank === undefined).map((item) => item.word);
    expect(fakes.every((word) => PSEUDO_WORDS_FR.includes(word))).toBe(true);
    for (const word of PSEUDO_WORDS_FR) expect(pack.frequencyRank(word)).toBeUndefined();
  });
});

describe("French expressions", () => {
  it.each(EXPRESSIONS)("%s", (line, expected) => {
    const tokens = pack.tokenize(line);
    const found = pack.findMwes(tokens).map((mwe) => {
      const parts = "parts" in mwe ? (mwe.parts as number[]) : [];
      return `${mwe.canonical}: ${parts.map((i) => tokens[i]?.text).join(" ")}`;
    });
    expect(found).toEqual(expected);
  });

  it("finds every expression of the list in its own words, with a Spanish meaning", () => {
    const lost = EXPRESSIONS_FR.filter(({ pattern, canonical }) => {
      const line = pattern.replace("ne …", "ne dort").replace(" … ", " ");
      const found = pack.findMwes(pack.tokenize(line)).map((mwe) => mwe.canonical);
      return !found.includes(canonical) || !dictionary.has(canonical);
    });
    expect(lost.map((e) => e.canonical)).toEqual([]);
  });

  it("explains a hard word inside an expression as the expression", () => {
    const isHard = (word: string) => isAboveLevelByLemma(word, pack, "B1");
    const items = glossaryItems("Il a pété les plombs.", pack, dictionary, isHard);
    expect(items.map((item) => item.key)).toContain("péter les plombs");
  });
});

describe("French priorities", () => {
  const spans = (line: string) => {
    const tokens = pack.tokenize(line);
    return pack.findPriorities(tokens, "es").map((s) => `${s.category}: ${s.note ?? ""}`);
  };

  it.each([
    ["Je n'ai pas encore mangé.", "tense-pattern: passé composé"],
    ["Elle était partie.", "tense-pattern: plus-que-parfait"],
    ["J'aurais aimé rester.", "tense-pattern: conditionnel passé"],
    ["Je vais te chanter ça.", "tense-pattern: futur proche"],
    ["Il vient de tomber.", "tense-pattern: passé récent"],
    ["Ils boivent trop.", "irregular-verb: boire"],
    ["La carte est sale.", "false-friend: sucio (no «sal» ni «sale»)"],
    ["Il me casse les pieds.", "idiom: casser les pieds"],
    ["Ton pote est là.", "slang: "],
  ])("%s", (line, expected) => {
    expect(spans(line)).toContain(expected);
  });

  it("does not take a state for a tense", () => {
    expect(spans("La porte est fermée.")).toEqual([]);
  });
});
