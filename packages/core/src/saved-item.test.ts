import { describe, expect, it } from "vitest";
import { newSavedItem, type SaveRequest, savedItemFingerprint } from "./saved-item";

const request: SaveRequest = {
  lang: "en",
  kind: "phrase",
  text: "white\nrabbit",
  sentence: "Follow the white\nrabbit.",
  title: "The Matrix (1999)",
  timestampMs: 63_000,
};

describe("newSavedItem", () => {
  it("keeps the word, its line, title and time, with whitespace tidied", () => {
    expect(newSavedItem(request, "id-1", 1000)).toEqual({
      id: "id-1",
      lang: "en",
      kind: "phrase",
      text: "white rabbit",
      sentence: "Follow the white rabbit.",
      titleRef: { title: "The Matrix (1999)" },
      timestampMs: 63_000,
      createdAt: 1000,
    });
  });

  it("omits the optional context it does not have", () => {
    const item = newSavedItem(
      { lang: "en", kind: "word", text: "rabbit", sentence: "rabbit" },
      "id-2",
      5,
    );
    expect(item).not.toHaveProperty("titleRef");
    expect(item).not.toHaveProperty("timestampMs");
  });

  it("rejects empty text", () => {
    expect(() => newSavedItem({ ...request, text: " \n" }, "x", 0)).toThrow();
  });

  it("rejects an invalid language tag or a line that is too long", () => {
    expect(() => newSavedItem({ ...request, lang: "<b>" }, "x", 0)).toThrow();
    expect(() => newSavedItem({ ...request, sentence: "a".repeat(3000) }, "x", 0)).toThrow();
  });
});

describe("savedItemFingerprint", () => {
  it("ignores case and spacing of the text, but not the line it came from", () => {
    const same = savedItemFingerprint({ ...request, text: "White  Rabbit" });
    expect(same).toBe(savedItemFingerprint(request));
    expect(savedItemFingerprint({ ...request, sentence: "Another line." })).not.toBe(same);
    expect(savedItemFingerprint({ ...request, title: "Another film" })).not.toBe(same);
  });
});
