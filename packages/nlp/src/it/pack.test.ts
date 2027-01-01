import { describe, expect, it } from "vitest";
import { lookupSelection } from "../dictionary/entries";
import { glossaryItems } from "../glossary";
import { isAboveLevelByLemma } from "../level";
import { checkPack } from "../pack-contract";
import { buildPlacementItems, PSEUDO_WORDS_IT } from "../placement";
import { segmentLine, selectionText } from "../segment";
import {
  EXPRESSIONS,
  loadItalian,
  loadItalianDictionary,
  loadItalianTable,
  SENTENCES,
} from "./it.fixture";
import { parseLemmaTableIt } from "./lemma";
import { FALSE_FRIENDS_IT_ES } from "./priority-list";

const pack = loadItalian();
const dictionary = loadItalianDictionary();
const { expressions } = loadItalianTable();
const expressionsOf = (line: string) => pack.findMwes(pack.tokenize(line)).map((m) => m.canonical);

describe("Italian words", () => {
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
    const line = "« L’amico d'Anna »: un po' di 'sto caffe', dov'è?";
    const parts = segmentLine(line, "it-IT");
    expect(parts.map((p) => p.text).join("")).toBe(line);
    for (const part of parts) expect(line.startsWith(part.text, part.index)).toBe(true);
    expect(selectionText("Ho visto l'uomo.", "it", 11, 11)).toEqual({ text: "uomo", kind: "word" });
  });

  it("does not mark what reads the same in Spanish, and marks what deceives", () => {
    expect(isAboveLevelByLemma("università", pack, "A1")).toBe(false);
    expect(isAboveLevelByLemma("ambulanze", pack, "A1")).toBe(false);
    expect(isAboveLevelByLemma("salire", pack, "A2")).toBe(true);
    expect(isAboveLevelByLemma("burro", pack, "A2")).toBe(true);
    expect(isAboveLevelByLemma("salire", pack, "B1")).toBe(false);
    expect(isAboveLevelByLemma("ginocchia", pack, "A1")).toBe(true);
    expect(isAboveLevelByLemma("andiamo", pack, "A1")).toBe(false);
  });

  it("skips odd lines of the table of forms", () => {
    const table = parseLemmaTableIt(
      `andare va vado\n\nvedere va\n+ porta portare\n+ portare porta\n= casa\n* B1 idiom|a tutta birra|\n* C9 idiom|no\n${"x".repeat(70)} y\n`,
    );
    expect([...table.first]).toEqual([
      ["va", "andare"],
      ["vado", "andare"],
    ]);
    expect(table.second.get("porta")).toBe("portare");
    expect([...table.transparent]).toEqual(["casa"]);
    expect(table.expressions.map((e) => e.canonical)).toEqual(["a tutta birra"]);
  });

  it("builds a level test that a Spanish speaker can not pass by likeness", () => {
    const items = buildPlacementItems(pack, ["famiglia", "scarpa"], 1);
    const real = items.filter((item) => item.rank !== undefined).map((item) => item.word);
    expect(real).not.toContain("famiglia");
    const fakes = items.filter((item) => item.rank === undefined).map((item) => item.word);
    expect(fakes.every((word) => PSEUDO_WORDS_IT.includes(word))).toBe(true);
    for (const word of PSEUDO_WORDS_IT) expect(pack.frequencyRank(word)).toBeUndefined();
  });

  it("explains a word by what it is in the line, and leaves names alone", () => {
    const look = (line: string, word: string) => {
      const at = line.indexOf(word);
      return lookupSelection(dictionary, pack, line, at, at).map((found) => found.term);
    };
    expect(look("Apri la porta.", "porta")[0]).toBe("porta");
    expect(look("Mi porta a casa.", "porta")[0]).toBe("portare");
    expect(look("Il suo peccato.", "peccato")[0]).toBe("peccato");
    expect(look("Un successo.", "successo")[0]).toBe("successo");
    expect(look("È successo.", "successo")[0]).toBe("succedere");
    expect(look("Il permesso.", "permesso")[0]).toBe("permesso");
    for (const word of ["constructormmi", "__proto__mmi", "constructorttelo"])
      expect(look(word, word)).toEqual([]);
    expect(look("Vivo con Porta.", "Porta")).toEqual(["porta"]);
  });
});

describe("Italian expressions", () => {
  it.each(EXPRESSIONS)("%s", (line, expected) => {
    const tokens = pack.tokenize(line);
    const found = pack
      .findMwes(tokens)
      .map((mwe) => `${mwe.canonical}: ${mwe.parts.map((i) => tokens[i]?.text).join(" ")}`);
    expect(found).toEqual(expected);
  });

  it.each([
    ["Ci vuole bene.", ["volere bene"]],
    ["Ci vuole coraggio.", ["ci vuole coraggio"]],
    ["Ci tiene per mano.", []],
    ["Ce la mettiamo nella borsa.", []],
    ["Ci mettiamo a tavola.", []],
    ["Vai sul sito.", []],
    ["L'ho messo sulla sedia.", []],
    ["Vado su.", ["andare su"]],
  ])("does not see an expression in its loose words: %s", (line, expected) => {
    expect(expressionsOf(line)).toEqual(expected);
  });

  it.each([
    "Ti chiamo domani.",
    "Lei mi chiama spesso.",
    "Vuole lavarti.",
    "Ti ha svegliato?",
    "Me la porti domani?",
  ])("does not take another person for oneself: %s", (line) => {
    expect(expressionsOf(line)).toEqual([]);
  });

  it.each([
    ["Mi chiamo Luca.", "chiamarsi"],
    ["Come ti chiami?", "chiamarsi"],
    ["Non ti preoccupare.", "preoccuparsi"],
    ["Non arrabbiarti.", "arrabbiarsi"],
    ["Smettila di lamentarti.", "lamentarsi"],
    ["Sedetevi, prego.", "sedersi"],
    ["Mi sedetti qui.", "sedersi"],
    ["Si sono alzati presto.", "alzarsi"],
  ])("finds what one does to oneself: %s", (line, expected) => {
    expect(expressionsOf(line)).toContain(expected);
  });

  it("finds every expression of the list in its own words, with a Spanish meaning", () => {
    expect(expressions.length).toBeGreaterThan(2_600);
    const lost = expressions.filter(({ pattern, canonical }) => {
      const line = pattern
        .replace("non …", "non dormo")
        .replace(" … ", " ")
        .replace("~", "dormire");
      return !expressionsOf(line).includes(canonical) || !dictionary.has(canonical);
    });
    expect(lost.map((e) => e.canonical)).toEqual([]);
  });

  it("explains a hard word inside an expression as the expression", () => {
    const isHard = (word: string) => isAboveLevelByLemma(word, pack, "A2");
    const items = glossaryItems("Mi ha piantato in asso.", pack, dictionary, isHard);
    expect(items.map((item) => item.key)).toContain("piantare in asso");
  });
});

describe("Italian priorities", () => {
  const spans = (line: string) =>
    pack.findPriorities(pack.tokenize(line), "es").map((s) => `${s.category}: ${s.note ?? ""}`);

  it.each([
    ["Non ho ancora mangiato.", "tense-pattern: passato prossimo"],
    ["È successo ieri.", "tense-pattern: passato prossimo (con essere)"],
    ["Era già partita.", "tense-pattern: trapassato prossimo (con essere)"],
    ["Avrei preferito restare.", "tense-pattern: condizionale passato"],
    ["Sto leggendo un libro.", "tense-pattern: stare + gerundio"],
    ["Partì all'alba.", "tense-pattern: passato remoto"],
    ["Vide la casa.", "tense-pattern: passato remoto"],
    ["Bevono troppo.", "irregular-verb: bere"],
    ["Il burro è finito.", "false-friend: mantequilla (no «burro»)"],
    ["Ti alza la voce.", "idiom: alzare la voce"],
    ["Andò via.", "phrasal-verb: andare via"],
    ["Che figata!", "slang: "],
  ])("%s", (line, expected) => {
    expect(spans(line)).toContain(expected);
  });

  it("says what every false friend means, also when it is first a verb", () => {
    const silent = [...FALSE_FRIENDS_IT_ES.keys()].filter(
      (word) => !spans(`un ${word}`).some((s) => s.startsWith("false-friend")),
    );
    expect(silent).toEqual([]);
  });

  it("does not call everyday words slang", () => {
    const line = "Che tipo di cosa bella hai fatto più forte?";
    expect(spans(line).filter((s) => s.startsWith("slang"))).toEqual([]);
  });

  it.each(["La porta è chiusa.", "Andrò a casa.", "Sì, è qui."])(
    "does not take a state or a future for a past: %s",
    (line) => {
      expect(spans(line).filter((s) => s.startsWith("tense-pattern"))).toEqual([]);
    },
  );
});
