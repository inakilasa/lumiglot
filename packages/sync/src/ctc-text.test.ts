import { describe, expect, it } from "vitest";
import { ctcText, parsePieces } from "./ctc-text";

const pieces = ["<unk>", "▁l'", "a", "c", "qu", "▁è"];
const BLANK = pieces.length;
/** Scores whose best class at each step is the one given. */
const steps = (...best: number[]) =>
  Float32Array.from(
    best.flatMap((b) => Array.from({ length: BLANK + 1 }, (_, k) => (k === b ? -0.1 : -5))),
  );

describe("ctcText", () => {
  it("merges repeats, drops blanks and joins the pieces into words", () => {
    expect(ctcText(steps(1, 1, 2, BLANK, 3, 4, 4, 2, BLANK, 5), pieces)).toBe("l'acqua è");
  });

  it("keeps a letter said twice when a blank separates it", () => {
    expect(ctcText(steps(2, BLANK, 2), pieces)).toBe("aa");
  });

  it("is empty for silence and ignores unknown pieces", () => {
    expect(ctcText(steps(BLANK, BLANK, 0), pieces)).toBe("");
    expect(ctcText(new Float32Array(0), pieces)).toBe("");
  });

  it("rejects scores of another model", () => {
    expect(() => ctcText(new Float32Array(BLANK + 2), pieces)).toThrow("do not match");
  });
});

describe("parsePieces", () => {
  it("reads one piece per line and rejects a damaged list", () => {
    expect(parsePieces("<unk>\n▁a\nb\n")).toEqual(["<unk>", "▁a", "b"]);
    for (const bad of ["", "a", "a\n\nb\n"]) expect(() => parsePieces(bad)).toThrow("Bad");
  });
});
