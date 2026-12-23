import { MOONSHINE_TINY, WHISPER_TINY } from "@lumiglot/sync";
import { describe, expect, it } from "vitest";
import { crashOwner, createFitHistory, HISTORY_KEY } from "./history";

const storage = (initial: Record<string, string> = {}) => {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
  };
};

describe("device history per model (ADR-0008)", () => {
  it("keeps a crash per model, and 'try again' forgets only that model's", () => {
    const history = createFitHistory(storage());
    history.recordCrash(MOONSHINE_TINY, "first-window");
    history.recordCrash(WHISPER_TINY, "session");
    expect(history.view()).toEqual({
      [MOONSHINE_TINY]: { crashed: "first-window" },
      [WHISPER_TINY]: { crashed: "session" },
    });
    history.clearCrash(WHISPER_TINY);
    expect(history.view()[WHISPER_TINY]).toEqual({});
    expect(history.view()[MOONSHINE_TINY]?.crashed).toBe("first-window");
  });

  it("crashes are kept across speech-code versions, 'too slow' only for the version measured", () => {
    const shared = storage();
    const old = createFitHistory(shared, "t10");
    old.recordCrash(WHISPER_TINY, "load");
    old.markSlow(MOONSHINE_TINY, 1.234);
    expect(old.view()[MOONSHINE_TINY]).toEqual({ slow: 1.23 });
    const next = createFitHistory(shared, "t11");
    expect(next.view()).toEqual({ [WHISPER_TINY]: { crashed: "load" }, [MOONSHINE_TINY]: {} });
  });

  it("manual choice per film language (primary subtag), cleared with undefined", () => {
    const history = createFitHistory(storage());
    history.setManual("en-GB", "none");
    history.setManual("es", WHISPER_TINY);
    expect(history.manual("en")).toBe("none");
    expect(history.manual("es-ES")).toBe(WHISPER_TINY);
    history.setManual("en", undefined);
    expect(history.manual("en")).toBeUndefined();
    history.setManual("", WHISPER_TINY); // no language: nothing stored
    expect(history.manual("")).toBeUndefined();
  });

  it("garbage, unknown fields or blocked storage read as an empty history and never throw", () => {
    for (const raw of ["{", '{"v":2,"records":[]}', '{"v":1,"records":[{"model":"x"}]}']) {
      expect(createFitHistory(storage({ [HISTORY_KEY]: raw })).view()).toEqual({});
    }
    const blocked = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    const history = createFitHistory(blocked);
    expect(() => history.recordCrash(WHISPER_TINY, "load")).not.toThrow();
    expect(history.view()).toEqual({});
  });

  it("a broken part never erases a crash record", () => {
    const raw = JSON.stringify({
      v: 1,
      records: [
        { model: WHISPER_TINY, crash: "session" },
        { model: MOONSHINE_TINY, slow: "x" },
      ],
      manual: { "<b>": "none" },
    });
    const history = createFitHistory(storage({ [HISTORY_KEY]: raw }));
    expect(history.view()).toEqual({ [WHISPER_TINY]: { crashed: "session" } });
    expect(history.manual("en")).toBeUndefined();
  });

  it("stores no more than the models and 20 languages", () => {
    const s = storage();
    const history = createFitHistory(s);
    const letter = (n: number) => String.fromCharCode(97 + n);
    for (let i = 0; i < 30; i += 1)
      history.setManual(`x${letter(i % 26)}${letter(i >> 4)}`, "none");
    const stored = JSON.parse(s.map.get(HISTORY_KEY) ?? "{}") as { manual: object };
    expect(Object.keys(stored.manual).length).toBeLessThanOrEqual(20);
  });
});

describe("crashOwner: migrating the shared mark of before M7b-T10", () => {
  it("a mark naming its model stays with it", () => {
    expect(crashOwner(MOONSHINE_TINY, [WHISPER_TINY])).toBe(MOONSHINE_TINY);
  });

  it("a legacy mark goes to Whisper if installed, else to the only installed model, else nowhere", () => {
    expect(crashOwner(undefined, [MOONSHINE_TINY, WHISPER_TINY])).toBe(WHISPER_TINY);
    expect(crashOwner(undefined, [MOONSHINE_TINY])).toBe(MOONSHINE_TINY);
    expect(crashOwner(undefined, [])).toBeUndefined();
  });
});
