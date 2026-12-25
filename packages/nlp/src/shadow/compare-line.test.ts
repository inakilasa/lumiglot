import { describe, expect, it } from "vitest";
import { compareSpokenLine, MAX_COMPARED_CHARS } from "./compare-line";

const statuses = (line: string, heard: string, lang = "en") =>
  compareSpokenLine(line, heard, lang)
    .parts.filter((p) => p.status)
    .map((p) => `${p.text}:${p.status}`);

describe("compareSpokenLine", () => {
  it("counts every word when the transcript matches, ignoring case and punctuation", () => {
    const result = compareSpokenLine("Where are you going?", "where are you going", "en");
    expect(result).toMatchObject({ heard: 4, total: 4 });
    expect(result.parts.map((p) => p.text).join("")).toBe("Where are you going?");
  });

  it("marks words the model did not write as missed, in order", () => {
    expect(statuses("I never said that.", "I said it")).toEqual([
      "I:heard",
      "never:missed",
      "said:heard",
      "that:missed",
    ]);
  });

  it("does not match a word out of order twice", () => {
    expect(statuses("you and you", "you")).toEqual(["you:heard", "and:missed", "you:missed"]);
  });

  it("treats English contractions and their long forms alike, either way round", () => {
    expect(
      compareSpokenLine("I don't know, it's late", "I do not know it is late", "en"),
    ).toMatchObject({ heard: 5, total: 5 });
    expect(compareSpokenLine("I do not know", "I don't know", "en-GB")).toMatchObject({
      heard: 4,
      total: 4,
    });
    expect(compareSpokenLine("You can't", "you cannot", "en")).toMatchObject({ heard: 2 });
  });

  it("needs both halves of a contraction", () => {
    expect(statuses("I don't know", "I do know")).toEqual([
      "I:heard",
      "don't:missed",
      "know:heard",
    ]);
  });

  it("ignores accents, case and apostrophe shapes", () => {
    expect(compareSpokenLine("¿Qué está pasando?", "que esta pasando", "es")).toMatchObject({
      heard: 3,
      total: 3,
    });
    expect(compareSpokenLine("J’ai faim", "j'ai faim", "fr")).toMatchObject({ heard: 2 });
  });

  it("reads small numbers as digits or words", () => {
    expect(compareSpokenLine("I have 3 kids", "I have three kids", "en")).toMatchObject({
      heard: 4,
      total: 4,
    });
    expect(compareSpokenLine("Tengo dos hijos", "tengo 2 hijos", "es")).toMatchObject({
      heard: 3,
    });
  });

  it("leaves a number it cannot judge out of the count instead of calling it missed", () => {
    const result = compareSpokenLine("Gate 42 now", "gate forty two now", "en");
    expect(result).toMatchObject({ heard: 2, total: 2 });
    expect(result.parts.find((p) => p.text === "42")?.status).toBe("unchecked");
  });

  it("forgives one typo in long words only", () => {
    expect(compareSpokenLine("Seriously", "seriosly", "en")).toMatchObject({ heard: 1 });
    expect(compareSpokenLine("word", "work", "en")).toMatchObject({ heard: 0, total: 1 });
  });

  it("reports nothing heard for an empty transcript", () => {
    expect(compareSpokenLine("Hello there", "", "en")).toMatchObject({ heard: 0, total: 2 });
  });

  it("bounds the work on long untrusted text", () => {
    const long = "word ".repeat(5_000);
    const result = compareSpokenLine(long, long, "en");
    expect(result.parts.map((p) => p.text).join("")).toBe(long); // the rest is shown, not judged
    expect(result.total).toBe(MAX_COMPARED_CHARS / 5);
    expect(result.heard).toBe(result.total);
  });

  it("keeps markup as plain text", () => {
    const result = compareSpokenLine("<b>Run</b>", "run", "en");
    expect(result.parts.map((p) => p.text).join("")).toBe("<b>Run</b>");
  });
});
