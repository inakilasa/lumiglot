import { englishPack, parseDictionary, parseFrequencyList } from "@lumiglot/nlp";
import { describe, expect, it, vi } from "vitest";

const pack = englishPack(parseFrequencyList("the\nrun\nturn\noff\nlight\n"));
const dictionary = parseDictionary(
  JSON.stringify({
    format: 1,
    entries: {
      run: [["v", ["correr"], []]],
      "turn off": [["v", ["apagar"], []]],
      serendipity: [["n", ["casualidad"], []]],
    },
  }),
);
let fail = false;
vi.mock("./data", () => ({
  loadLanguage: async () => {
    if (fail) throw new Error("no file");
    return { pack, dictionary };
  },
}));
vi.mock("../shared/settings", async (original) => ({
  ...(await original<typeof import("../shared/settings")>()),
  readSettings: async () => ({ level: "A1" }),
}));

const { glosses, lookup } = await import("./lookup");

describe("dictionary answers", () => {
  it("looks up the clicked word's lemma", async () => {
    const reply = await lookup({
      type: "lookup",
      lang: "en",
      line: "She runs home.",
      from: 4,
      to: 4,
    });
    expect(reply.status).toBe("ready");
    expect(reply.results[0]?.term).toBe("run");
    expect(reply.results[0]?.senses[0]?.[1]).toEqual(["correr"]);
  });

  it("says unavailable for another language and failed when the file does not load", async () => {
    expect(
      (await lookup({ type: "lookup", lang: "de", line: "Hallo", from: 0, to: 0 })).status,
    ).toBe("unavailable");
    fail = true;
    expect((await lookup({ type: "lookup", lang: "en", line: "run", from: 0, to: 0 })).status).toBe(
      "failed",
    );
    expect((await glosses({ type: "glosses", lang: "en", line: "run" })).status).toBe("failed");
    fail = false;
  });

  it("glosses only words above the level", async () => {
    const reply = await glosses({ type: "glosses", lang: "en", line: "The run of serendipity" });
    expect(reply.status).toBe("ready");
    expect(reply.items.map((i) => i.surface)).toEqual(["serendipity"]);
  });
});
