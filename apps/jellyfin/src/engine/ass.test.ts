import { describe, expect, it } from "vitest";
import { serializeAss } from "./ass";

const line = {
  startMs: 3_661_230,
  endMs: 3_663_000,
  text: "The dusty\nlantern.",
  native: "El farol\npolvoriento.",
  words: [{ key: "dusty", surface: "dusty", gloss: "polvoriento" }],
};
const events = (text: string) => text.split("\n").filter((row) => row.startsWith("Dialogue:"));

describe("serializeAss", () => {
  it("puts both languages together and the hard word in colour", () => {
    const [said, after, card] = events(serializeAss([line], true));
    expect(said).toBe(
      "Dialogue: 0,1:01:01.23,1:01:03.00,Line,,0,0,0,," +
        "The {\\c&H5CD3FF&}dusty{\\c&HFFFFFF&}\\Nlantern.\\N{\\fs24}\\h\\N{\\fs48\\b0}– El farol polvoriento.",
    );
    // The translation stays four seconds more.
    expect(after).toBe(
      "Dialogue: 0,1:01:03.00,1:01:07.00,Line,,0,0,0,,{\\fs48\\b0}– El farol polvoriento.",
    );
    // Ten seconds, longer than its line.
    expect(card).toMatch(/^Dialogue: 0,1:01:01\.23,1:01:11\.23,Word,.*dusty.*polvoriento$/);
  });

  it("loses no line when two are said at once", () => {
    const over = { ...line, startMs: line.startMs + 500, endMs: line.startMs + 900, text: "Oi!" };
    for (const both of [true, false]) expect(serializeAss([line, over], both)).toContain("Oi!");
  });

  it("leaves the translation out in the mode with one language", () => {
    expect(serializeAss([line], false)).not.toContain("farol");
  });

  it("takes no orders from the text of a subtitle", () => {
    const bad = {
      ...line,
      text: "{\\p1}a\u0001\\Nb\nDialogue: 0,x",
      native: "{\\fs900}c",
      words: [{ key: "a", surface: "{\\an8}a", gloss: "b\nDialogue: 1" }],
    };
    const rows = events(serializeAss([bad], true));
    expect(rows).toHaveLength(3);
    expect(rows.join("")).not.toMatch(/\{\\(p1|fs900|an8)/);
  });
});
