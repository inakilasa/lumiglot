import { readFileSync } from "node:fs";
import { buildPack, parseDictionary } from "@lumiglot/nlp";
import { parseSubtitles } from "@lumiglot/subtitles";
import { describe, expect, it } from "vitest";
import { lookupWord, type PrepareInput, prepare } from "./prepare";

const data = (path: string) =>
  readFileSync(`${import.meta.dirname}/../../../../data/${path}`, "utf8");
const tools = {
  pack: buildPack("en", { frequency: data("en/frequency-25k.txt"), lemmas: "" }).pack,
  dictionary: parseDictionary(data("en-es/dictionary.json")),
};

const srt = (lines: string[]) =>
  lines
    .map((line, i) => `${i + 1}\n00:00:0${i * 3},000 --> 00:00:0${i * 3 + 2},500\n${line}\n`)
    .join("\n");

const input: PrepareInput = {
  study: srt(["The dusty lantern.", "Turn it off!"]),
  native: srt(["El farol polvoriento.", "¡Apágalo!"]),
  studyLang: "en",
  nativeLang: "es",
  level: "B1",
};

describe("prepare", () => {
  it("gives each line its translation and its hard words", () => {
    const film = prepare(input, tools);
    expect(film.lines.map((line) => [line.text, line.native])).toEqual([
      ["The dusty lantern.", "El farol polvoriento."],
      ["Turn it off!", "¡Apágalo!"],
    ]);
    expect(film.lines[0]?.words.map((word) => word.key)).toEqual(["dusty", "lantern"]);
    expect(film.keyWords.map((word) => word.key)).toEqual(["dusty", "lantern"]);
  });

  it("makes subtitle files a player can read", () => {
    const film = prepare(input, tools);
    const dual = parseSubtitles(film.dualSrt ?? "").cues[0]?.text;
    expect(dual).toBe("The DUSTY LANTERN.\nEl farol polvoriento.");
    expect(film.wordsSrt).toContain("\nLANTERN = ");
    expect(parseSubtitles(film.originalSrt).cues.map((cue) => cue.text)).toEqual([
      "The dusty lantern.",
      "Turn it off!",
    ]);
  });

  it("treats an expression of easy words like a hard word", () => {
    const study = srt(["So far, so good.", "Don't give up, ok?", "He came home."]);
    const film = prepare({ ...input, study }, tools);
    expect(film.keyWords.map((word) => word.key)).toEqual(["so far so good", "give up"]);
    expect(film.wordsSrt).toContain("SO FAR, SO GOOD.\nSO FAR, SO GOOD = hasta ahora todo bien");
    expect(film.wordsSrt).toContain("Don't GIVE UP, ok?\n");
    expect(film.wordsSrt).toContain("GIVE UP = rendirse, dejar de");
  });

  it("works without a translation, or without word data for the language", () => {
    expect(prepare({ ...input, native: null }, tools).dualSrt).toBeNull();
    const other = prepare(input, null);
    expect(other.wordsSrt).toBeNull();
    expect(other.keyWords).toEqual([]);
    expect(other.dualSrt).not.toBeNull();
  });
});

describe("a French film", () => {
  const french = {
    pack: buildPack("fr", {
      frequency: data("fr/frequency-25k.txt"),
      lemmas: data("fr/lemmas.txt"),
    }).pack,
    dictionary: parseDictionary(data("fr-es/dictionary.json")),
  };

  it("marks and explains the hard words", () => {
    const study = srt(["Il a trouvé une lanterne.", "Je m'en vais."]);
    const film = prepare({ ...input, study, native: null, studyLang: "fr", level: "A2" }, french);
    expect(film.wordsSrt).toContain("LANTERNE");
    expect(film.wordsSrt).toContain("farol");
    expect(film.keyWords.map((word) => word.key)).toContain("lanterne");
  });

  it("looks up a word inside a contraction, its expression first", () => {
    expect(lookupWord("C'est l'empreinte du loup.", 8, french)[0]?.key).toBe("empreinte");
    expect(lookupWord("Je m'en vais.", 8, french)[0]?.key).toBe("s'en aller");
  });
});

describe("an Italian film", () => {
  const italian = {
    pack: buildPack("it", {
      frequency: data("it/frequency-25k.txt"),
      lemmas: data("it/lemmas.txt"),
    }).pack,
    dictionary: parseDictionary(data("it-es/dictionary.json")),
  };

  it("marks and explains the hard words, not the ones that read the same in Spanish", () => {
    const study = srt(["Ho visto una scimmia all'università."]);
    const film = prepare({ ...input, study, native: null, studyLang: "it", level: "A2" }, italian);
    expect(film.wordsSrt).toContain("SCIMMIA");
    expect(film.wordsSrt).toContain("mono");
    expect(film.keyWords.map((word) => word.key)).toEqual(["scimmia"]);
  });

  it("looks up a word inside a contraction, its expression first", () => {
    expect(lookupWord("Nell'armadio.", 5, italian)[0]?.key).toBe("armadio");
    expect(lookupWord("Non ce la faccio più.", 10, italian)[0]?.key).toBe("farcela");
  });
});

describe("lookupWord", () => {
  it("puts the expression a word belongs to first", () => {
    expect(lookupWord("Turn it off!", 0, tools).map((word) => word.key)).toEqual([
      "turn off",
      "turn",
    ]);
  });
});
