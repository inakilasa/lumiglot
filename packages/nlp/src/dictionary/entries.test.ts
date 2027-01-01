import { describe, expect, it } from "vitest";
import { englishPack } from "../en/pack";
import { parseFrequencyList } from "../frequency";
import { lookupSelection } from "./entries";
import { parseDictionary } from "./format";

const pack = englishPack(parseFrequencyList("the\nrun\nturn\noff\nlight\nrabbit\nwhite\n"));
const dictionary = parseDictionary(
  JSON.stringify({
    format: 1,
    entries: {
      run: [["v", ["correr"], []]],
      turn: [["v", ["girar"], []]],
      "turn off": [["v", ["apagar"], []]],
      light: [["n", ["luz"], ["brightness"]]],
    },
  }),
);

describe("lookupSelection", () => {
  const line = "Turn it off, he ran.";

  it("finds the lemma of a tapped word", () => {
    const [first] = lookupSelection(dictionary, pack, line, 16, 16);
    expect(first?.term).toBe("run");
    expect(first?.senses[0]?.[1]).toEqual(["correr"]);
  });

  it("puts the expression of the tapped word first, as the line says it", () => {
    const results = lookupSelection(dictionary, pack, line, 0, 0);
    expect(results.map((r) => [r.term, r.kind])).toEqual([
      ["turn off", "expression"],
      ["turn", "word"],
    ]);
    expect(results[0]?.text).toBe("Turn it off");
  });

  it("leaves the expression out for a word in the middle of it", () => {
    const results = lookupSelection(dictionary, pack, "Turn the light off", 9, 9);
    expect(results.map((r) => r.term)).toEqual(["light"]);
  });

  it("returns nothing for unknown words", () => {
    expect(lookupSelection(dictionary, pack, "Neo sleeps.", 0, 0)).toEqual([]);
  });

  it("accepts the offsets in either order", () => {
    expect(lookupSelection(dictionary, pack, line, 8, 0).length).toBe(2);
  });

  it("does not add an expression that excludes the selected words", () => {
    const results = lookupSelection(dictionary, pack, "Turn it off, he ran.", 16, 16);
    expect(results.map((r) => r.term)).toEqual(["run"]);
  });
});
