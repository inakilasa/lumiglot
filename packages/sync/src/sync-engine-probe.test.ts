import { describe, expect, it } from "vitest";
import { SyncDiagnostics } from "./diagnostics";
import { diagnosticFindings, formatReport } from "./diagnostics-report";
import type { ProbeEvent } from "./engine-types";
import { SyncEngine } from "./sync-engine";
import {
  CLIPS,
  type ClipSpec,
  FORCE_ASR,
  fakeAudioSource,
  fakeTranscriber,
  film,
  perfectAnswer,
  renderTrial,
} from "./testing";

// M7b-T3: what `locate` reports to the on-device diagnostics view.
const trial = { clip: CLIPS[0] as ClipSpec, startMs: 300_000, durationMs: 62_000 };
const audio = renderTrial(trial);

describe("SyncEngine.locate probe", () => {
  it("reports levels, checkpoints and the envelope lock", async () => {
    const events: ProbeEvent[] = [];
    const engine = new SyncEngine({ audio: fakeAudioSource(audio) });
    const result = await engine.locate(film.cues, {
      language: "en",
      budgetMs: 600_000,
      probe: (e) => events.push(e),
    });
    expect(result.kind).toBe("locked");
    const levels = events.filter((e) => e.kind === "level");
    expect(levels.length).toBeGreaterThanOrEqual(Math.floor(result.heardMs / 1000) - 1);
    expect(levels.every((l) => l.rmsDbfs < -10 && l.rmsDbfs > -60)).toBe(true);
    const checkpoints = events.filter((e) => e.kind === "checkpoint");
    expect(checkpoints[0]).toMatchObject({ heardMs: 25_000, windowMs: 25_000, decision: "listen" });
    expect(checkpoints.at(-1)).toMatchObject({ heardMs: result.heardMs, decision: "lock" });
    expect(events.at(-1)).toEqual({ kind: "result", result });
  });

  it("without a speech model, ambiguous checkpoints say the model is missing", async () => {
    const diagnostics = new SyncDiagnostics();
    const engine = new SyncEngine({ audio: fakeAudioSource(audio) });
    const result = await engine.locate(film.cues, {
      language: "en",
      budgetMs: 600_000,
      policy: FORCE_ASR,
      probe: diagnostics.probe,
    });
    expect(result).toMatchObject({ kind: "undecided", reason: "ended" });
    const snapshot = diagnostics.snapshot();
    expect(snapshot.asrSkips["no-model"]).toBeGreaterThan(0);
    expect(snapshot.checkpoints.at(-1)?.decision).toBe("confirm");
    const codes = diagnosticFindings(snapshot).map((f) => f.code);
    expect(codes).toContain("no-model");
    expect(codes).toContain("ambiguous");
    expect(formatReport(snapshot)).toContain("result: undecided (ended)");
  });

  it("reports each transcription with its snippet and verdict", async () => {
    const diagnostics = new SyncDiagnostics();
    const transcriber = fakeTranscriber(audio, trial.startMs, perfectAnswer(film));
    const engine = new SyncEngine({ audio: fakeAudioSource(audio), transcriber });
    const result = await engine.locate(film.cues, {
      language: "en",
      budgetMs: 600_000,
      policy: FORCE_ASR,
      probe: diagnostics.probe,
    });
    expect(result).toMatchObject({ kind: "locked", via: "asr" });
    const snapshot = diagnostics.snapshot();
    expect(snapshot.asrStarted).toBeGreaterThanOrEqual(1);
    const last = snapshot.asr.at(-1);
    expect(last).toMatchObject({ kind: "asr", reason: "chosen", locked: true });
    expect(last?.kind === "asr" && last.snippet.length).toBeGreaterThan(0);
    expect(diagnosticFindings(snapshot)).toEqual([{ code: "locked" }]);
  });

  it("a throwing probe never breaks listening", async () => {
    const engine = new SyncEngine({ audio: fakeAudioSource(audio) });
    const result = await engine.locate(film.cues, {
      language: "en",
      budgetMs: 600_000,
      probe: () => {
        throw new Error("observer bug");
      },
    });
    expect(result.kind).toBe("locked");
  });
});
