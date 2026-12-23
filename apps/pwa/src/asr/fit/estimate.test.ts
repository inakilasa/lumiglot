import { MOONSHINE_TINY, WHISPER_TINY } from "@lumiglot/sync";
import { describe, expect, it } from "vitest";
import { estimateModel, memoryFit, slowdown, speedOf, transcribes } from "./estimate";
import { REFERENCE_SLICE_MS as REF } from "./fit-table";

describe("estimate", () => {
  it("slowdown: the CPU timing against the reference, else the platform's assumed default", () => {
    expect(slowdown({ platform: "desktop", sliceMs: REF * 2 })).toBe(2);
    expect(slowdown({ platform: "android" })).toBe(3);
    expect(slowdown({ platform: "apple-mobile", sliceMs: REF, cores: 2 })).toBe(1.5); // few cores
    expect(slowdown({ platform: "desktop", sliceMs: 0.1 })).toBe(0.5); // never claims more than 2×
  });

  it("memory: Whisper is too big for the iPhone budget, Moonshine may be tight; 8 GB desktop fits both", () => {
    expect(memoryFit(WHISPER_TINY, { platform: "apple-mobile" })).toBe("too-big");
    expect(memoryFit(MOONSHINE_TINY, { platform: "apple-mobile" })).toBe("tight");
    expect(memoryFit(WHISPER_TINY, { platform: "desktop", memoryGb: 8 })).toBe("fits");
    expect(memoryFit(MOONSHINE_TINY, { platform: "desktop", memoryGb: 8 })).toBe("fits");
  });

  it("speed words from window time ÷ audio", () => {
    expect([0.1, 0.35, 0.5, 0.8, 0.81].map(speedOf)).toEqual([
      "fast",
      "fast",
      "keeps-up",
      "keeps-up",
      "too-slow",
    ]);
  });

  it("on the reference desktop: Moonshine fast, Whisper keeps up (measured window times)", () => {
    const ref = { platform: "desktop", sliceMs: REF } as const;
    expect(estimateModel(MOONSHINE_TINY, ref, 0)).toMatchObject({ speed: "fast", ratio: 0.06 });
    expect(estimateModel(WHISPER_TINY, ref, 0)).toMatchObject({ speed: "keeps-up", ratio: 0.43 });
  });

  it("storage: enough when installed, unknown or with room for the download plus a margin", () => {
    const free = (freeBytes: number) => ({ platform: "desktop", freeBytes }) as const;
    expect(estimateModel(WHISPER_TINY, free(0), 0).enoughSpace).toBe(true);
    expect(estimateModel(WHISPER_TINY, { platform: "desktop" }, 80e6).enoughSpace).toBe(true);
    expect(estimateModel(WHISPER_TINY, free(140e6), 80e6).enoughSpace).toBe(false);
    expect(estimateModel(WHISPER_TINY, free(150e6), 80e6).enoughSpace).toBe(true);
  });

  it("languages: Moonshine English only, Whisper every language", () => {
    expect(transcribes(MOONSHINE_TINY, "en-US")).toBe(true);
    expect(transcribes(MOONSHINE_TINY, "es")).toBe(false);
    expect(transcribes(WHISPER_TINY, "")).toBe(true);
  });
});
