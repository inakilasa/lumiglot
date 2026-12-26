import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseFrequencyList } from "../frequency";
import { MWE_CASES, NEGATIVE_LINES } from "./mwe.fixture";
import { englishPack } from "./pack";

const pack = englishPack(
  parseFrequencyList(
    readFileSync(new URL("../../../../data/en/frequency-25k.txt", import.meta.url), "utf8"),
  ),
);

function canonicals(line: string): string[] {
  return pack.findMwes(pack.tokenize(line)).map((m) => m.canonical);
}

describe("English multi-word expressions", () => {
  it("finds a separable phrasal verb as a token range", () => {
    const tokens = pack.tokenize("Turn the lights off now.");
    expect(pack.findMwes(tokens)).toEqual([
      { start: 0, end: 4, canonical: "turn off", category: "phrasal-verb" },
    ]);
  });

  it("matches inflected forms and possessive slots", () => {
    expect(canonicals("She turned it down.")).toEqual(["turn down"]);
    expect(canonicals("He made up his mind.")).toEqual(["make up one's mind"]);
    expect(canonicals("Don't pull Anna's leg.")).toEqual(["pull someone's leg"]);
  });

  it('does not read "let\'s" as the verb of a "let" expression', () => {
    expect(canonicals("Let's go!")).toEqual([]);
    expect(canonicals("Let’s go in.")).toEqual([]);
    expect(canonicals("Let's get out of here.")).not.toContain("let out");
    expect(canonicals("Let him go!")).toEqual(["let go"]);
  });

  it("prefers the longest expression on overlap", () => {
    expect(canonicals("We ran out of time.")).toEqual(["run out of"]);
  });

  it("lets collocations take an optional determiner", () => {
    expect(canonicals("Take a seat.")).toEqual(["take a seat"]);
    expect(canonicals("Take your seat.")).toEqual(["take a seat"]);
    expect(pack.findMwes(pack.tokenize("Take a seat."))[0]?.category).toBe("collocation");
  });

  it("does not bridge a gap across a preposition or a conjunction", () => {
    expect(canonicals("Look at the sky up there.")).toEqual([]);
    expect(canonicals("Turn left and walk off.")).toEqual([]);
  });

  it("does not match phrasal verbs or collocations across punctuation", () => {
    expect(canonicals("Take care, look, the sky is up there.")).toEqual(["take care"]);
    expect(canonicals("Turn. The lights off.")).toEqual([]);
    expect(canonicals("Look, up there!")).toEqual([]);
    expect(canonicals("So far, so good.")).toEqual(["so far so good"]);
  });

  it("takes a demonstrative object and a non-article word after the particle", () => {
    expect(canonicals("Turn that off!")).toEqual(["turn off"]);
    expect(canonicals("Pick that up.")).toEqual(["pick up"]);
    expect(canonicals("Turn it off this instant.")).toEqual(["turn off"]);
  });

  it("does not read a contraction as a possessive", () => {
    expect(canonicals("Change it's mind.")).toEqual([]);
  });

  it("stays quiet on lines without expressions", () => {
    for (const line of NEGATIVE_LINES) expect(canonicals(line), line).toEqual([]);
  });

  it("returns nothing for an empty line", () => {
    expect(pack.findMwes([])).toEqual([]);
  });

  it("reaches at least 85% recall on the 100-sentence fixture", () => {
    expect(MWE_CASES).toHaveLength(100);
    let expected = 0;
    let found = 0;
    const missed: string[] = [];
    for (const { sentence, expected: wanted } of MWE_CASES) {
      const got = canonicals(sentence);
      for (const canonical of wanted) {
        expected++;
        if (got.includes(canonical)) found++;
        else missed.push(`${sentence} → ${canonical} (got ${got.join(", ")})`);
      }
    }
    expect(found / expected, missed.join("\n")).toBeGreaterThanOrEqual(0.85);
  });
});
