import { describe, expect, it } from "vitest";
import { defaultStudyLang, readLastLang, rememberLang } from "./study-lang";

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    data,
  };
}

describe("study language", () => {
  it("remembers a valid choice and ignores anything else", () => {
    const storage = fakeStorage();
    rememberLang("fr", storage);
    expect(readLastLang(storage)).toBe("fr");
    rememberLang("<script>", storage);
    expect(readLastLang(storage)).toBe("fr");
    expect(readLastLang(fakeStorage({ "lumiglot.watch.lastLang": "xx" }))).toBeUndefined();
    expect(readLastLang(undefined)).toBeUndefined();
  });

  it("survives storage that throws", () => {
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readLastLang(broken)).toBeUndefined();
    expect(() => rememberLang("de", broken)).not.toThrow();
  });

  it("starts with the profile's language, else the last one, else English", () => {
    expect(defaultStudyLang("fr", "de")).toBe("fr");
    expect(defaultStudyLang("pt-BR", undefined)).toBe("pt");
    expect(defaultStudyLang("en", "de")).toBe("de");
    expect(defaultStudyLang("ja", "de")).toBe("de");
    expect(defaultStudyLang(undefined, undefined)).toBe("en");
    expect(defaultStudyLang("en", "bogus")).toBe("en");
  });
});
