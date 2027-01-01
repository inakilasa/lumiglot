import { englishPack, parseDictionary, parseFrequencyList } from "@lumiglot/nlp";
import { describe, expect, it, vi } from "vitest";
import { glossesReplySchema, lookupReplySchema } from "../shared/messages";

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
let nativeLang = "es";
vi.mock("./data", () => ({
  loadLanguage: async () => {
    if (fail) throw new Error("no file");
    return { pack, dictionary };
  },
}));
vi.mock("../shared/settings", async (original) => ({
  ...(await original<typeof import("../shared/settings")>()),
  readSettings: async () => ({ level: "A1", levelEs: "A1", nativeLang }),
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

  it("explains no hard words of the viewer's own language", async () => {
    const ask = () => glosses({ type: "glosses", lang: "es", line: "serendipity" });
    expect(await ask()).toEqual({ status: "unavailable", items: [] });
    nativeLang = "en";
    expect((await ask()).status).toBe("ready");
    nativeLang = "es";
  });

  it("glosses an expression of easy words, and gives at most as many as a reply takes", async () => {
    const line =
      "Turn it off. ".repeat(3) + Array.from({ length: 30 }, () => "serendipity").join(" ");
    const reply = await glosses({ type: "glosses", lang: "en", line });
    expect(reply.items.map((i) => [i.surface, i.kind])).toEqual([
      ["Turn it off", "expression"],
      ["serendipity", "word"],
    ]);
    expect(glossesReplySchema.safeParse(reply).success).toBe(true);
  });

  it("offers the expression of the clicked word to save, unless it is too long", async () => {
    const ask = (line: string) => lookup({ type: "lookup", lang: "en", line, from: 0, to: 0 });
    expect((await ask("Turn it off")).results[0]).toMatchObject({
      term: "turn off",
      text: "Turn it off",
    });
    const long = `Turn ${"x".repeat(250)} off`;
    const reply = await ask(long);
    expect(reply.results[0]?.text).toBeUndefined();
    expect(lookupReplySchema.safeParse(reply).success).toBe(true);
    const shown = await glosses({ type: "glosses", lang: "en", line: long });
    expect(shown.items[0]?.surface).toBe("turn off");
  });
});
