import { MOONSHINE_TINY, WHISPER_TINY } from "@lumiglot/sync";
import { describe, expect, it } from "vitest";
import { chooseAsrModel } from "../model-choice";
import { fitFacts, slowdownStep, storageBucket } from "./fit-facts";

describe("fitFacts: diagnostics lines, coarse values only", () => {
  it("free storage and CPU only in wide steps", () => {
    expect([undefined, 1e8, 1e9, 5e9, 64e9].map(storageBucket)).toEqual([
      "?",
      "< 0.5 GB",
      "0.5–2 GB",
      "2–10 GB",
      "> 10 GB",
    ]);
    expect([0.2, 1.1, 1.3, 2.74].map(slowdownStep)).toEqual(["×0.5", "×1", "×1.5", "×2.5"]);
  });

  it("inputs, choice, estimate, and measured against the estimate", () => {
    const device = {
      platform: "apple-mobile",
      cores: 6,
      sliceMs: 6.2,
      freeBytes: 12_345_678_901,
    } as const;
    const choice = chooseAsrModel({
      language: "en",
      device,
      installed: [MOONSHINE_TINY],
      missingBytes: {},
      history: {},
    });
    const facts = fitFacts(device, 1.3, choice, { median: 0.09, windows: 12, tooSlow: false });
    expect(facts).toEqual({
      "asr.fit.inputs": "apple-mobile, memory ? GB, cores 5–8, free > 10 GB, cpu ×1.5",
      "asr.fit.choice": `${MOONSHINE_TINY} (best), using ${MOONSHINE_TINY}`,
      "asr.fit.estimate": `${MOONSHINE_TINY}: tight, fast 0.08; ${WHISPER_TINY}: too-big, keeps-up 0.52, skip apple-whisper`,
      "asr.fit.measured": "0.09 over 12 windows (estimate 0.08)",
    });
  });
});
