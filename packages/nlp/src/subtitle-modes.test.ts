import { describe, expect, it } from "vitest";
import {
  effectiveMode,
  type LegacyDisplay,
  type ModeContext,
  modeLayers,
  modeNotice,
} from "./subtitle-modes";

const legacy = (patch: Partial<LegacyDisplay> = {}): LegacyDisplay => ({
  nativeLineOff: false,
  highlight: true,
  ...patch,
});
const context = (patch: Partial<ModeContext> = {}): ModeContext => ({
  hasNativeTrack: true,
  dictionary: "ready",
  learnerLang: "es",
  studyLang: "en",
  ...patch,
});

describe("modeLayers", () => {
  it("gives each stored mode its own layers", () => {
    expect(modeLayers("original", legacy())).toEqual({ nativeLine: false, wordGlosses: false });
    expect(modeLayers("native", legacy())).toEqual({ nativeLine: true, wordGlosses: false });
    expect(modeLayers("hardWords", legacy())).toEqual({ nativeLine: false, wordGlosses: true });
  });

  it("ignores the old settings once a mode is stored", () => {
    expect(modeLayers("original", legacy({ highlight: true }))).toEqual({
      nativeLine: false,
      wordGlosses: false,
    });
  });

  it("keeps the old behaviour when no mode is stored", () => {
    expect(modeLayers(undefined, legacy())).toEqual({ nativeLine: true, wordGlosses: true });
    expect(modeLayers(undefined, legacy({ nativeLineOff: true }))).toEqual({
      nativeLine: false,
      wordGlosses: true,
    });
    expect(modeLayers(undefined, legacy({ highlight: false }))).toEqual({
      nativeLine: true,
      wordGlosses: false,
    });
  });
});

describe("effectiveMode", () => {
  it("shows the stored mode", () => {
    expect(effectiveMode("hardWords", legacy(), true)).toBe("hardWords");
  });
  it("picks the closest mode to the old settings", () => {
    expect(effectiveMode(undefined, legacy(), true)).toBe("native");
    expect(effectiveMode(undefined, legacy(), false)).toBe("hardWords");
    expect(effectiveMode(undefined, legacy({ highlight: false }), false)).toBe("original");
    expect(effectiveMode(undefined, legacy({ nativeLineOff: true }), true)).toBe("hardWords");
  });
});

describe("modeNotice", () => {
  const native = modeLayers("native", legacy());
  const words = modeLayers("hardWords", legacy());
  it("says nothing when nothing is missing", () => {
    expect(modeNotice(native, context())).toBeNull();
    expect(modeNotice(words, context())).toBeNull();
    expect(
      modeNotice(modeLayers("original", legacy()), context({ dictionary: "failed" })),
    ).toBeNull();
  });
  it("reports a missing native track", () => {
    expect(modeNotice(native, context({ hasNativeTrack: false }))).toBe("noNativeTrack");
  });
  it("reports each way the dictionary can be missing", () => {
    expect(modeNotice(words, context({ dictionary: "unavailable" }))).toBe("noDictionary");
    expect(modeNotice(words, context({ dictionary: "failed" }))).toBe("dictionaryFailed");
    expect(modeNotice(words, context({ dictionary: "loading" }))).toBe("dictionaryLoading");
  });
  it("reports translations in another language than the learner's", () => {
    expect(modeNotice(words, context({ learnerLang: "fr" }))).toBe("glossLangDiffers");
  });
  it("treats regional codes of the gloss language as the same language", () => {
    expect(modeNotice(words, context({ learnerLang: "es-MX" }))).toBeNull();
  });
  it("expects a learner of Spanish to read English", () => {
    const spanish = { studyLang: "es-MX" };
    expect(modeNotice(words, context({ ...spanish, learnerLang: "en-GB" }))).toBeNull();
    expect(modeNotice(words, context({ ...spanish, learnerLang: "es" }))).toBe("glossLangDiffers");
  });
  it("does not care about the dictionary in native mode", () => {
    expect(modeNotice(native, context({ dictionary: "unavailable" }))).toBeNull();
  });
});
