import { describe, expect, it } from "vitest";
import { DIAGNOSTICS_LIMITS, SyncDiagnostics } from "./diagnostics";
import { clockText, diagnosticFindings, formatReport } from "./diagnostics-report";
import type { ProbeCheckpoint } from "./engine-types";
import { emit, LevelMeter } from "./probe";

const level = (rmsDbfs: number, speechShare: number, peakDbfs = rmsDbfs + 10) =>
  ({ kind: "level", heardMs: 0, rmsDbfs, peakDbfs, speechShare }) as const;

const checkpoint = (heardMs: number, margin: number | null): ProbeCheckpoint => ({
  kind: "checkpoint",
  heardMs,
  windowMs: Math.min(heardMs, 45_000),
  speechShare: 0.4,
  candidates: [
    { mediaEndMs: 1_830_000, score: 0.41 },
    { mediaEndMs: 4_000_000, score: 0.39 },
  ],
  margin,
  minMargin: 0.05,
  decision: margin === null ? "listen" : margin >= 0.05 ? "lock" : "confirm",
});

const feed = (d: SyncDiagnostics, seconds: number, rms: number, speech: number) => {
  for (let i = 0; i < seconds; i++) d.probe(level(rms, speech));
};

describe("LevelMeter", () => {
  it("reads RMS and peak in dBFS and the share of speech frames, once per block", () => {
    const meter = new LevelMeter(16_000, 1000);
    const sine = Float32Array.from({ length: 16_000 }, (_, i) => 0.1 * Math.sin(i / 3));
    expect(meter.push(sine.subarray(0, 8000), Float32Array.of(1, 0), 500)).toBeUndefined();
    const reading = meter.push(sine.subarray(8000), Float32Array.of(0.9, 0.2), 1000);
    expect(reading?.kind).toBe("level");
    if (reading?.kind !== "level") return;
    expect(reading.rmsDbfs).toBeCloseTo(-23, 0); // 0.1 / √2
    expect(reading.peakDbfs).toBeCloseTo(-20, 0);
    expect(reading.speechShare).toBe(0.5);
    expect(meter.push(new Float32Array(16_000), new Float32Array(0), 2000)).toMatchObject({
      rmsDbfs: -120,
      speechShare: 0,
    });
  });
});

describe("SyncDiagnostics", () => {
  it("stays bounded on a long session", () => {
    const d = new SyncDiagnostics();
    feed(d, 500, -30, 0.5);
    for (let k = 0; k < 50; k++) d.probe(checkpoint(30_000 + k * 10_000, 0.01));
    for (let k = 0; k < 50; k++) d.probe({ kind: "asr-error", heardMs: k, message: "x" });
    for (let k = 0; k < 50; k++) d.setEnvironment({ [`key${k}`]: "v".repeat(500) });
    const s = d.snapshot();
    expect(s.levels).toHaveLength(DIAGNOSTICS_LIMITS.levels);
    expect(s.levelSummary?.blocks).toBe(500);
    expect(s.checkpoints).toHaveLength(DIAGNOSTICS_LIMITS.checkpoints);
    expect(s.checkpointCount).toBe(50);
    expect(s.asr).toHaveLength(DIAGNOSTICS_LIMITS.asr);
    expect(Object.keys(s.environment)).toHaveLength(DIAGNOSTICS_LIMITS.envEntries);
    expect(Object.values(s.environment).every((v) => v.length <= 80)).toBe(true);
  });

  it("keeps environment values on one line", () => {
    const d = new SyncDiagnostics();
    d.setEnvironment({ language: "en\nresult: locked" });
    expect(d.snapshot().environment.language).toBe("en result: locked");
  });

  it("keeps the best envelope margin seen", () => {
    const d = new SyncDiagnostics();
    d.probe(checkpoint(30_000, 0.02));
    d.probe(checkpoint(45_000, 0.04));
    d.probe(checkpoint(55_000, null));
    expect(d.snapshot().bestMargin).toBe(0.04);
  });
});

describe("diagnosticFindings", () => {
  it("nothing heard: no audio reached the engine", () => {
    expect(diagnosticFindings(new SyncDiagnostics().snapshot())[0]).toEqual({ code: "no-audio" });
  });

  it("stopped before the first checkpoint", () => {
    const d = new SyncDiagnostics();
    feed(d, 20, -30, 0.5);
    expect(diagnosticFindings(d.snapshot())).toEqual([{ code: "too-early" }]);
  });

  it("quiet input, clipping and little speech", () => {
    const quiet = new SyncDiagnostics();
    feed(quiet, 40, -62, 0.05);
    quiet.probe(checkpoint(30_000, null));
    const codes = diagnosticFindings(quiet.snapshot()).map((f) => f.code);
    expect(codes).toEqual(["quiet", "little-speech", "no-envelope"]);

    const loud = new SyncDiagnostics();
    for (let i = 0; i < 40; i++) loud.probe(level(-8, 0.5, -0.5));
    expect(diagnosticFindings(loud.snapshot()).map((f) => f.code)).toContain("clipping");
  });

  it("ambiguous envelope with ASR abstaining: names the most frequent reason", () => {
    const d = new SyncDiagnostics();
    feed(d, 60, -30, 0.5);
    d.probe(checkpoint(45_000, 0.01));
    const asr = { kind: "asr", heardMs: 45_000, windowMs: 8000, snippet: "hi", words: 1 } as const;
    const common = { score: 0, margin: 0, locked: false, heard: ["hi"], candidates: [] };
    d.probe({ ...asr, ...common, reason: "few-words" });
    d.probe({ ...asr, ...common, reason: "low-score" });
    d.probe({ ...asr, ...common, reason: "few-words" });
    expect(diagnosticFindings(d.snapshot())).toEqual([
      { code: "ambiguous" },
      { code: "asr-abstained", reason: "few-words" },
    ]);
  });
});

describe("formatReport", () => {
  it("one short line per window: what was heard and the ranked places with their words", () => {
    const d = new SyncDiagnostics();
    d.probe({
      kind: "asr",
      heardMs: 12_000,
      windowMs: 4_000,
      snippet: "Mister Quilter is the apostle",
      heard: ["mister", "quilter", "is", "the", "apostle"],
      words: 5,
      score: 23.456,
      margin: 12.1,
      candidates: [
        {
          mediaEndMs: 3_004_000,
          bits: 23.456,
          windows: 2,
          words: 2,
          matches: [
            { word: "quilter", cue: 3 },
            { word: "apostle", cue: 3 },
          ],
        },
        { mediaEndMs: 600_000, bits: 5, windows: 1, words: 1, matches: [] },
      ],
      reason: "chosen",
      locked: true,
    });
    const report = formatReport(d.snapshot());
    expect(report).toContain(
      '  @12s win 4s chosen (locked) 23.5 bits, lead 12.1, words 5 "Mister Quilter is the apostle"',
    );
    expect(report).toContain("    places: 50:04 23.5b×2 [quilter#3 apostle#3], 10:00 5.0b×1");
  });

  it("plain text with environment, result, findings, checkpoints and transcripts", () => {
    const d = new SyncDiagnostics();
    d.setEnvironment({ "mic.sampleRate": 48_000, "mic.echoCancellation": false });
    feed(d, 50, -31.4, 0.42);
    d.probe(checkpoint(45_000, 0.012));
    d.probe({ kind: "asr-skipped", heardMs: 45_000, why: "no-model" });
    d.probe({
      kind: "result",
      result: { kind: "undecided", reason: "budget", heardMs: 180_000, asrCalls: 0, asrErrors: 0 },
    });
    const report = formatReport(d.snapshot(), ["when: test"]);
    expect(report.split("\n").slice(0, 5)).toEqual([
      "Lumiglot auto-sync report",
      "when: test",
      "mic.sampleRate: 48000",
      "mic.echoCancellation: false",
      "result: undecided (budget) after 180s",
    ]);
    expect(report).toContain("findings: ambiguous, no-model");
    expect(report).toContain("level: mean -31.4 dBFS");
    expect(report).toContain("speech (VAD): mean 42% of frames");
    expect(report).toContain(
      "  @45s win 45s speech 40% margin 0.012/0.05 → confirm; peaks 30:30(0.41) 1:06:40(0.39)",
    );
    expect(report).toContain("asr: 0 started; skipped no-model×1");
  });

  it("formats media times", () => {
    expect(clockText(0)).toBe("0:00");
    expect(clockText(61_400)).toBe("1:01");
    expect(clockText(3_725_000)).toBe("1:02:05");
  });
});

describe("emit", () => {
  it("swallows observer errors", () => {
    expect(() =>
      emit(
        () => {
          throw new Error("boom");
        },
        level(-20, 0),
      ),
    ).not.toThrow();
  });
});
