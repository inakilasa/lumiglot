import type { NativeTrack } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import { nativeByCue, nativeView } from "./nativeLines";

const native = (lines: NativeTrack["lines"]): NativeTrack => ({
  lang: "es",
  source: { provider: "upload", ref: "x" },
  offsetMs: 0,
  lines,
  createdAt: 0,
});

describe("nativeByCue", () => {
  it("returns nothing without a native track", () => {
    expect(nativeByCue(undefined).size).toBe(0);
  });

  it("puts a multi-cue line under its first cue and joins native lines", () => {
    const map = nativeByCue(
      native([{ primaryIds: ["a", "b"], native: ["Hola", "mundo"], confidence: 1 }]),
    );
    expect(map.get("a")).toBe("Hola\nmundo");
    expect(map.has("b")).toBe(false);
  });

  it("ignores unmatched and empty lines", () => {
    const map = nativeByCue(
      native([
        { primaryIds: [], native: ["suelta"], confidence: 0 },
        { primaryIds: ["c"], native: [], confidence: 0 },
        { primaryIds: ["d"], native: ["  "], confidence: 0.5 },
      ]),
    );
    expect(map.size).toBe(0);
  });
});

describe("nativeView", () => {
  it("always shows in always mode", () => {
    expect(nativeView("always", false)).toBe("text");
  });
  it("keeps blurred and hidden text unreadable until revealed", () => {
    expect(nativeView("blur", false)).toBe("blurred");
    expect(nativeView("hidden", false)).toBe("hidden");
    expect(nativeView("blur", true)).toBe("text");
    expect(nativeView("hidden", true)).toBe("text");
  });
});
