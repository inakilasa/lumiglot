import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { segmentLine, selectionText } from "./segment";

const words = (text: string, lang = "en") =>
  segmentLine(text, lang)
    .filter((s) => s.isWord)
    .map((s) => s.text);

describe("segmentLine", () => {
  it("splits English and Spanish lines into words, keeping contractions", () => {
    expect(words("Wake up, Neo. Don't move!")).toEqual(["Wake", "up", "Neo", "Don't", "move"]);
    expect(words("¿Qué tal, señor?", "es")).toEqual(["Qué", "tal", "señor"]);
  });

  it("handles line breaks and dashes of dialogue", () => {
    expect(words("- Is everything in place?\n- You're not to relieve me.")).toEqual([
      "Is",
      "everything",
      "in",
      "place",
      "You're",
      "not",
      "to",
      "relieve",
      "me",
    ]);
  });

  it("keeps curly apostrophes, numbers and hyphenated words", () => {
    expect(words("Don’t pay 1,000 for a well-known name")).toEqual(
      expect.arrayContaining(["Don’t", "1,000", "for", "a"]),
    );
    expect(words("well-known").join("")).toBe("wellknown");
  });

  it("finds no words in music notes, punctuation or an empty line", () => {
    expect(words("♪♪ ... ♪♪")).toEqual([]);
    expect(segmentLine("", "en")).toEqual([]);
  });

  it("reports each segment's offset in the line", () => {
    const line = "Wake up, Neo.";
    for (const s of segmentLine(line, "en")) {
      expect(line.slice(s.index, s.index + s.text.length)).toBe(s.text);
    }
  });

  it("never loses text and tolerates bad language tags", () => {
    fc.assert(
      fc.property(fc.string(), fc.constantFrom("en", "es", "xx-invalid", ""), (text, lang) => {
        return (
          segmentLine(text, lang)
            .map((s) => s.text)
            .join("") === text
        );
      }),
    );
  });
});

describe("selectionText", () => {
  const line = "Follow the white\nrabbit, Neo.";
  const at = (word: string) => line.indexOf(word);

  it("returns one word", () => {
    expect(selectionText(line, "en", at("white"), at("white"))).toEqual({
      text: "white",
      kind: "word",
    });
  });

  it("returns a phrase in either order, joining line breaks with a space", () => {
    const phrase = { text: "the white\nrabbit".replace("\n", " "), kind: "phrase" };
    expect(selectionText(line, "en", at("the"), at("rabbit"))).toEqual(phrase);
    expect(selectionText(line, "en", at("rabbit"), at("the"))).toEqual(phrase);
  });

  it("keeps inner punctuation but not what follows the last word", () => {
    expect(selectionText(line, "en", at("rabbit"), at("Neo")).text).toBe("rabbit, Neo");
  });

  it("is empty when no word is in range", () => {
    expect(selectionText(line, "en", 1000, 2000).text).toBe("");
  });
});
