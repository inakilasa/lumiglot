import type { Profile } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import { needsNativeTrack } from "./needs-native";

const profile = (display: Partial<Profile["display"]>, nativeLang = "es"): Profile => ({
  id: "me",
  targetLang: "en",
  nativeLang,
  cefr: "B1",
  priorities: [],
  display: { bilingual: false, fontScale: 1, ...display },
});

describe("needsNativeTrack", () => {
  it("is true for the native mode and for the older default", () => {
    expect(needsNativeTrack(profile({ subtitleMode: "native" }), "en")).toBe(true);
    expect(needsNativeTrack(profile({}), "en")).toBe(true);
  });
  it("is false for modes without a native line or with the native line off", () => {
    expect(needsNativeTrack(profile({ subtitleMode: "original" }), "en")).toBe(false);
    expect(needsNativeTrack(profile({ subtitleMode: "hardWords" }), "en")).toBe(false);
    expect(needsNativeTrack(profile({ nativeMode: "off" }), "en")).toBe(false);
  });
  it("is false when the languages are the same or the native one is unknown", () => {
    expect(needsNativeTrack(profile({ subtitleMode: "native" }, "es-ES"), "es")).toBe(false);
    expect(needsNativeTrack(profile({ subtitleMode: "native" }, ""), "en")).toBe(false);
  });
});
