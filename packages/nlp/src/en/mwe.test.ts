import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseExpressions } from "../dictionary/expressions-file";
import { parseDictionary } from "../dictionary/format";
import { parseFrequencyList } from "../frequency";
import { buildMweIndex } from "./mwe";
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
      {
        start: 0,
        end: 4,
        parts: [0, 3],
        canonical: "turn off",
        category: "phrasal-verb",
        level: "A2",
      },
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

  it("finds structures after a contraction", () => {
    expect(canonicals("You'd better go.")).toEqual(["had better"]);
    expect(canonicals("I'd rather stay.")).toEqual(["would rather"]);
    expect(canonicals("We're supposed to wait.")).toEqual(["be supposed to"]);
    expect(canonicals("I used to live here.")).toEqual(["used to"]);
    expect(canonicals("I'm used to it.")).toEqual(["be used to"]);
  });

  it("tells a negative from its opposite", () => {
    expect(canonicals("I can't help it.")).toEqual(["can't help"]);
    expect(canonicals("I can help.")).toEqual([]);
  });

  it("leaves out what only looks like an expression", () => {
    for (const line of [
      "It can be used to open doors.",
      "That's what I saw.",
      "You'll get it.",
      "I'll sleep on the couch.",
      "It takes a year in Paris.",
      "Take me home in Dad's car.",
      "I see you're off.",
      "I like the way in the way you talk.",
    ]) {
      expect(canonicals(line), line).toEqual([]);
    }
    expect(canonicals("They let him in.")).toEqual(["let in"]);
  });

  it("finds some expressions only before a pause", () => {
    expect(canonicals("He left for good.")).toEqual(["for good"]);
    expect(canonicals("It is for good people.")).toEqual([]);
  });

  it("does not take a subject or another verb for the object", () => {
    expect(canonicals("If you make me come up there.")).toEqual(["come up"]);
    expect(canonicals("I figure I should get out.")).toEqual(["get out"]);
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

describe("the Spanish meanings", () => {
  const read = (path: string) =>
    readFileSync(new URL(`../../../../data/en-es/${path}`, import.meta.url), "utf8");
  const written = parseExpressions(read("expressions.txt"));
  const names = new Set([...buildMweIndex((w) => w).values()].flat().map((p) => p.canonical));

  it("has one for every expression, and none to spare", () => {
    expect([...names].filter((name) => !written.has(name.toLowerCase()))).toEqual([]);
    const known = new Set([...names].map((name) => name.toLowerCase()));
    expect([...written.keys()].filter((name) => !known.has(name))).toEqual([]);
  });

  it("is what the dictionary file says", () => {
    const dictionary = parseDictionary(read("dictionary.json"));
    const old = [...written].filter(
      ([name, sense]) => JSON.stringify(dictionary.get(name)) !== JSON.stringify([sense]),
    );
    expect(old.map(([name]) => name)).toEqual([]);
  });
});
