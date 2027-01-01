import { describe, expect, it } from "vitest";
import { englishPack } from "./en/pack";
import { expressionAt, offsetsToMark } from "./expressions";
import { parseFrequencyList } from "./frequency";

const pack = englishPack(parseFrequencyList("the\nturn\nlight\noff\nso\nfar\ngood\n"));
const marked = (line: string, level: "A2" | "C1") =>
  [...offsetsToMark(line, pack, (word) => word === "lantern", level)].sort((a, b) => a - b);

describe("offsetsToMark", () => {
  it("marks hard words and the words of an expression, not its object", () => {
    expect(marked("Turn the light off", "A2")).toEqual([0, 15]);
    expect(marked("Turn the lantern off", "A2")).toEqual([0, 9, 17]);
    expect(marked("Turn the lantern off", "C1")).toEqual([9]);
  });
});

describe("expressionAt", () => {
  it("gives the expression as the line says it, with its punctuation, on one line", () => {
    expect(expressionAt("So far, so good.", 3, pack)).toBe("So far, so good");
    expect(expressionAt("Turn\nit off!", 0, pack)).toBe("Turn it off");
  });
  it("gives nothing for the object or another word", () => {
    expect(expressionAt("Turn the light off", 9, pack)).toBeNull();
    expect(expressionAt("The light", 4, pack)).toBeNull();
  });
});
