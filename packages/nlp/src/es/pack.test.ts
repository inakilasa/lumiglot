import { describe, expect, it } from "vitest";
import { lookupSelection } from "../dictionary/entries";
import { glossaryItems } from "../glossary";
import { isAboveLevelByLemma } from "../level";
import { checkPack } from "../pack-contract";
import { buildPlacementItems, PSEUDO_WORDS_ES } from "../placement";
import {
  EXPRESSIONS,
  loadSpanish,
  loadSpanishDictionary,
  loadSpanishTable,
  SENTENCES,
} from "./es.fixture";
import { FALSE_FRIENDS_ES_EN } from "./priority-list";
import { subjunctiveOf } from "./subjunctive";

const pack = loadSpanish();
const dictionary = loadSpanishDictionary();
const { expressions } = loadSpanishTable();
const expressionsOf = (line: string) => pack.findMwes(pack.tokenize(line)).map((m) => m.canonical);

describe("Spanish words", () => {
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

  it("does not mark what reads the same in English, and marks what deceives", () => {
    expect(isAboveLevelByLemma("hospitales", pack, "A1")).toBe(false);
    expect(isAboveLevelByLemma("coincidencia", pack, "A1")).toBe(false);
    expect(isAboveLevelByLemma("éxito", pack, "A2")).toBe(true);
    expect(isAboveLevelByLemma("éxito", pack, "B1")).toBe(false);
    expect(isAboveLevelByLemma("rodillas", pack, "A1")).toBe(true);
    expect(isAboveLevelByLemma("vamos", pack, "A1")).toBe(false);
  });

  it("builds a level test that an English speaker can not pass by likeness", () => {
    const items = buildPlacementItems(pack, ["hospital", "zapato"], 1);
    expect(items.map((item) => item.word)).not.toContain("hospital");
    const fakes = items.filter((item) => item.rank === undefined).map((item) => item.word);
    expect(fakes.every((word) => PSEUDO_WORDS_ES.includes(word))).toBe(true);
    for (const word of PSEUDO_WORDS_ES) {
      expect(pack.frequencyRank(word)).toBeUndefined();
      expect(dictionary.has(word)).toBe(false);
    }
  });

  it("explains a word by what it is in the line, and leaves names alone", () => {
    const look = (line: string, word: string) => {
      const at = line.indexOf(word);
      return lookupSelection(dictionary, pack, line, at, at).map((found) => found.term);
    };
    expect(look("Está en la cocina.", "cocina")[0]).toBe("cocina");
    expect(look("Ella cocina bien.", "cocina")[0]).toBe("cocinar");
    expect(look("Un vino.", "vino")[0]).toBe("vino");
    expect(look("Él vino ayer.", "vino")[0]).toBe("venir");
    expect(look("Mi trabajo.", "trabajo")[0]).toBe("trabajo");
    expect(look("Yo trabajo aquí.", "trabajo")[0]).toBe("trabajar");
    expect(look("Vivo con Paz.", "Paz")).toEqual(["paz"]);
    for (const word of ["constructorme", "__proto__melo"]) expect(look(word, word)).toEqual([]);
  });
});

describe("Spanish expressions", () => {
  it.each(EXPRESSIONS)("%s", (line, expected) => {
    const tokens = pack.tokenize(line);
    const found = pack
      .findMwes(tokens)
      .map((mwe) => `${mwe.canonical}: ${mwe.parts.map((i) => tokens[i]?.text).join(" ")}`);
    expect(found).toEqual(expected);
  });

  it.each([
    "Te llamo mañana.",
    "Mi madre me llama.",
    "Quiere lavarte.",
    "Se lo dejé a tu hermano.",
    "Es su vida.",
    "¿Me lo traes?",
  ])("does not take another person for oneself: %s", (line) => {
    expect(expressionsOf(line)).toEqual([]);
  });

  it("does not take a noun for a verb with pronouns", () => {
    expect(expressionsOf("Me voy a casa.")).not.toContain("casarse");
  });

  it.each([
    ["Me llamo Ana.", "llamarse"],
    ["¿Cómo te llamas?", "llamarse"],
    ["Me llamaba Ana.", "llamarse"],
    ["No te preocupes.", "no te preocupes"],
    ["Levántate.", "levantarse"],
    ["Sentaos.", "sentarse"],
    ["Me senté aquí.", "sentarse"],
    ["Se sienta aquí.", "sentarse"],
    ["Cuando me muera.", "morirse"],
    ["Antes de irme.", "irse"],
    ["Se van a casar.", "casarse"],
    ["Me puse nervioso.", "ponerse nervioso"],
    ["Se fue.", "irse"],
  ])("finds what one does to oneself: %s", (line, expected) => {
    expect(expressionsOf(line)).toContain(expected);
  });

  it("finds every expression of the list in its own words, with an English meaning", () => {
    expect(expressions.length).toBeGreaterThan(2_500);
    const lost = expressions.filter(({ pattern, canonical }) => {
      const line = pattern
        .replace("no …", "no duermo")
        .replace(" … ", " ")
        .replace("~ndo", "durmiendo")
        .replace("~", "dormir");
      return !expressionsOf(line).includes(canonical) || !dictionary.has(canonical);
    });
    expect(lost.map((e) => e.canonical)).toEqual([]);
  });

  it("explains a hard word inside an expression as the expression", () => {
    const isHard = (word: string) => isAboveLevelByLemma(word, pack, "A2");
    const items = glossaryItems("Lo pillaron con las manos en la masa.", pack, dictionary, isHard);
    expect(items.map((item) => item.key)).toContain("pillar con las manos en la masa");
  });
});

describe("Spanish priorities", () => {
  const spans = (line: string, nativeLang = "en") =>
    pack
      .findPriorities(pack.tokenize(line), nativeLang)
      .map((s) => `${s.category}: ${s.note ?? ""}`);

  it.each([
    ["No lo he visto.", "tense-pattern: pretérito perfecto"],
    ["Ya se habían ido.", "tense-pattern: pluscuamperfecto"],
    ["Habría preferido quedarme.", "tense-pattern: condicional compuesto"],
    ["Ojalá hubiera venido.", "tense-pattern: pluscuamperfecto de subjuntivo"],
    ["Espero que haya llegado.", "tense-pattern: perfecto de subjuntivo"],
    ["Estoy leyendo un libro.", "tense-pattern: estar + gerundio"],
    ["Quiero que vengas.", "tense-pattern: presente de subjuntivo"],
    ["Si tuviera dinero...", "tense-pattern: imperfecto de subjuntivo"],
    ["Durmieron poco.", "irregular-verb: dormir"],
    ["Está embarazada.", "false-friend: pregnant (not “embarrassed”)"],
    ["¡Qué chévere!", "slang: "],
    ["Metió la pata.", "idiom: meter la pata"],
  ])("%s", (line, expected) => {
    expect(spans(line)).toContain(expected);
  });

  it("says what every false friend means, but only to who reads English", () => {
    const silent = [...FALSE_FRIENDS_ES_EN.keys()].filter(
      (word) => !spans(`un ${word}`).some((s) => s.startsWith("false-friend")),
    );
    expect(silent).toEqual([]);
    expect(spans("Está embarazada.", "fr").join()).not.toContain("false-friend");
  });

  it.each([
    "Hable más alto.",
    "Era tarde.",
    "Espera aquí.",
    "La puerta está cerrada.",
    "Va a casa.",
    "Siéntese.",
    "Cállese.",
    "Póngase cómodo.",
    "Dese prisa.",
    "La casa que compré.",
    "Cuando llegué, no estaba.",
  ])("does not take an order or a state for a tense: %s", (line) => {
    expect(spans(line).filter((s) => s.startsWith("tense-pattern"))).toEqual([]);
  });

  it.each([
    ["esperara", "esperar", "imperfecto de subjuntivo"],
    ["espera", "esperar", undefined],
    ["quisiera", "querer", "imperfecto de subjuntivo"],
    ["quiera", "querer", "presente de subjuntivo"],
    ["pase", "pasar", "presente de subjuntivo"],
    ["esté", "estar", "presente de subjuntivo"],
    ["pasase", "pasar", "imperfecto de subjuntivo"],
    ["fuéramos", "ir", "imperfecto de subjuntivo"],
    ["eran", "ser", undefined],
    ["tenía", "tener", undefined],
    ["perdida", "perder", undefined],
    ["estuve", "estar", undefined],
  ])("tells the mood of %s", (form, verb, expected) => {
    expect(subjunctiveOf(form, verb)).toBe(expected);
  });
});
