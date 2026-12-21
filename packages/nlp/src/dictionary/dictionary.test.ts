import { describe, expect, it } from "vitest";
import {
  lookupDictionary,
  MAX_DICTIONARY_CHARS,
  parseDictionary,
  serializeDictionary,
} from "./format";
import { createTeiReader, DictionaryBuilder, type TeiEntry } from "./tei";
import { TEI_FIXTURE } from "./tei.fixture";

function build(wanted: string[]) {
  const builder = new DictionaryBuilder(new Set(wanted));
  const entries: TeiEntry[] = [];
  const read = createTeiReader((entry) => {
    entries.push(entry);
    builder.add(entry);
  });
  for (const line of TEI_FIXTURE.split("\n")) read(line);
  return { entries, result: builder.result() };
}

describe("TEI reader", () => {
  it("reads body entries only and decodes entities", () => {
    const { entries } = build([]);
    expect(entries.map((e) => e.orth)).toEqual([
      "run",
      "run",
      "March",
      "march",
      "Abel",
      "turn off",
      "unwanted",
    ]);
    expect(entries[1]?.definition).toBe("to move fast & on foot");
    expect(entries[0]?.translations).toEqual([["carrera", "racha"]]);
  });
});

describe("DictionaryBuilder", () => {
  const { result } = build(["run", "march", "abel", "turn off"]);

  it("keeps only wanted headwords", () => {
    expect([...result.keys()].sort()).toEqual(["march", "run", "turn off"]);
  });

  it("merges parts of speech, dedupes glosses and keeps one English definition", () => {
    expect(result.get("run")).toEqual([
      ["n", ["carrera", "racha"], ["act of running"]],
      ["v", ["correr", "dirigir"], ["to move fast & on foot"]],
    ]);
  });

  it("prefers the lowercase headword over the capitalised one", () => {
    expect(result.get("march")).toEqual([["v", ["marchar"], []]]);
  });

  it("fills a missing English definition when merging the same part of speech", () => {
    const builder = new DictionaryBuilder(new Set(["x"]));
    builder.add({ orth: "x", pos: "n", translations: [["a"]], definition: undefined });
    builder.add({ orth: "x", pos: "n", translations: [["b"]], definition: "def" });
    expect(builder.result().get("x")).toEqual([["n", ["a", "b"], ["def"]]]);
  });

  it("drops proper names and names parts of speech", () => {
    expect(result.has("abel")).toBe(false);
    expect(result.get("turn off")?.[0]?.[0]).toBe("phrase");
  });
});

describe("dictionary file", () => {
  const { result } = build(["run", "turn off"]);

  it("round-trips and looks terms up ignoring case and spacing", () => {
    const dictionary = parseDictionary(serializeDictionary(result));
    expect(lookupDictionary(dictionary, "  Turn   OFF ")?.[0]?.[1]).toEqual(["apagar"]);
    expect(lookupDictionary(dictionary, "missing")).toBeUndefined();
  });

  it("rejects wrong shapes, oversized lists and too large files", () => {
    expect(() => parseDictionary("{}")).toThrow();
    expect(() => parseDictionary('{"format":2,"entries":{}}')).toThrow();
    const tooMany = JSON.stringify({
      format: 1,
      entries: { a: [["n", ["1", "2", "3", "4", "5", "6", "7"], []]] },
    });
    expect(() => parseDictionary(tooMany)).toThrow();
    expect(() => parseDictionary("x".repeat(MAX_DICTIONARY_CHARS + 1))).toThrow("too large");
  });

  it("does not let a __proto__ key reach prototypes", () => {
    const json = '{"format":1,"entries":{"__proto__":[["n",["x"],[]]]}}';
    const dictionary = parseDictionary(json);
    expect(dictionary.size).toBe(0);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.getPrototypeOf({})).toBe(Object.prototype);
  });
});
