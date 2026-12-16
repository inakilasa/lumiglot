import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseFrequencyList } from "../frequency";
import {
  enabledCategories,
  keepEnabled,
  NO_PRIORITIES,
  PRIORITY_CATEGORIES,
  togglePriority,
} from "../pack";
import { englishPack } from "./pack";

const pack = englishPack(
  parseFrequencyList(
    readFileSync(new URL("../../../../data/en/frequency-25k.txt", import.meta.url), "utf8"),
  ),
);

function found(line: string, native = "es") {
  const tokens = pack.tokenize(line);
  return pack.findPriorities(tokens, native).map((s) => ({
    category: s.category,
    text: tokens
      .slice(s.start, s.end)
      .map((t) => t.text)
      .join(" "),
    note: s.note,
  }));
}

describe("findPriorities", () => {
  it("flags irregular verb forms but not basic auxiliaries", () => {
    const hits = found("She wrote it and then I forgot it");
    expect(hits.filter((h) => h.category === "irregular-verb").map((h) => h.text)).toEqual([
      "wrote",
      "forgot",
    ]);
    expect(found("I was there and had it")).toEqual([]);
  });

  it("maps phrasal verbs and idioms from the expression finder", () => {
    const hits = found("Turn it off, it costs an arm and a leg");
    expect(hits.map((h) => h.category)).toContain("phrasal-verb");
  });

  it("flags slang", () => {
    expect(found("Dude, that's legit")).toEqual([
      { category: "slang", text: "Dude", note: undefined },
      { category: "slang", text: "legit", note: undefined },
    ]);
  });

  it("flags false friends only for Spanish speakers", () => {
    expect(found("The library is quiet")[0]?.category).toBe("false-friend");
    expect(found("The library is quiet", "fr")).toEqual([]);
  });

  it("finds tense patterns", () => {
    expect(found("I have never seen it").some((h) => h.note === "present perfect")).toBe(true);
    expect(found("He had finished already").some((h) => h.note === "past perfect")).toBe(true);
    expect(found("We would have won").some((h) => h.note === "conditional perfect")).toBe(true);
    expect(found("I used to live there").some((h) => h.note === "used to")).toBe(true);
    expect(found("I've lost it").some((h) => h.note === "present perfect")).toBe(true);
  });

  it("ignores look-alikes of tense patterns", () => {
    const tense = (l: string) => found(l).filter((h) => h.category === "tense-pattern");
    expect(tense("He's tired")).toEqual([]);
    expect(tense("I'm used to it")).toEqual([]);
    expect(tense("It has indeed begun to rain")).toEqual([]);
    expect(found("Turn left").filter((h) => h.category === "irregular-verb")).toEqual([]);
  });

  it("does not match tense patterns without a participle", () => {
    expect(found("I have a car").filter((h) => h.category === "tense-pattern")).toEqual([]);
  });
});

describe("priority toggles", () => {
  it("treats an empty profile as everything on", () => {
    expect(enabledCategories([])).toEqual([...PRIORITY_CATEGORIES]);
  });

  it("ignores unknown entries", () => {
    expect(enabledCategories(["idiom", "future-thing"])).toEqual(["idiom"]);
  });

  it("toggles from the default without losing the others", () => {
    const off = togglePriority([], "slang", false);
    expect(enabledCategories(off)).toEqual(PRIORITY_CATEGORIES.filter((c) => c !== "slang"));
    expect(enabledCategories(togglePriority(off, "slang", true))).toEqual([...PRIORITY_CATEGORIES]);
  });

  it("can switch everything off and back on, keeping unknown entries", () => {
    let p: string[] = ["future-thing"];
    for (const c of PRIORITY_CATEGORIES) p = togglePriority(p, c, false);
    expect(p).toContain(NO_PRIORITIES);
    expect(enabledCategories(p)).toEqual([]);
    expect(p).toContain("future-thing");
    expect(enabledCategories(togglePriority(p, "idiom", true))).toEqual(["idiom"]);
  });

  it("filters spans by enabled categories", () => {
    const tokens = pack.tokenize("Dude, I wrote it");
    const spans = pack.findPriorities(tokens, "es");
    expect(keepEnabled(spans, ["slang"]).map((s) => s.category)).toEqual(["slang"]);
  });
});
