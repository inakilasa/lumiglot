import { describe, expect, it } from "vitest";
import { trackSchema } from "./schema";

const base = {
  id: "t",
  lang: "en",
  source: { provider: "manual", ref: "a.srt" },
  cues: [{ id: "1", startMs: 0, endMs: 1000, text: "Hi" }],
  createdAt: 1,
};

describe("track.native (M6-T1)", () => {
  it("accepts tracks stored before M6, without a native track", () => {
    expect(trackSchema.safeParse(base).success).toBe(true);
  });

  it("accepts a valid aligned native track", () => {
    const native = {
      lang: "es",
      source: { provider: "manual", ref: "b.srt" },
      offsetMs: -200,
      createdAt: 2,
      lines: [{ primaryIds: ["1"], native: ["Hola"], confidence: 0.8 }],
    };
    expect(trackSchema.safeParse({ ...base, native }).success).toBe(true);
  });

  it("rejects out-of-range confidence and oversized groups", () => {
    const line = { primaryIds: ["1"], native: ["Hola"], confidence: 2 };
    const native = { lang: "es", source: base.source, offsetMs: 0, createdAt: 2, lines: [line] };
    expect(trackSchema.safeParse({ ...base, native }).success).toBe(false);
    const big = { ...line, confidence: 1, native: ["a", "b", "c", "d"] };
    expect(trackSchema.safeParse({ ...base, native: { ...native, lines: [big] } }).success).toBe(
      false,
    );
  });
});
