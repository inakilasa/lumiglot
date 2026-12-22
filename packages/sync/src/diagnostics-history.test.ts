import { describe, expect, it } from "vitest";
import { DIAGNOSTICS_LIMITS, SyncDiagnostics } from "./diagnostics";
import { formatReport } from "./diagnostics-report";
import type { LocateResult, ProbeCheckpoint } from "./engine-types";

// M7b-T5: the report keeps the wrong lock, its checkpoints and the rejection after
// "Identify again", bounded.
const checkpoint = (heardMs: number, held = false): ProbeCheckpoint => ({
  kind: "checkpoint",
  heardMs,
  windowMs: 30_000,
  speechShare: 0.4,
  candidates: [{ mediaEndMs: 1_830_000, score: 0.41 }],
  margin: 0.08,
  minMargin: 0.05,
  decision: held ? "listen" : "lock",
  ...(held ? { held } : {}),
});

const locked = (mediaTimeMs: number): { kind: "result"; result: LocateResult } => ({
  kind: "result",
  result: {
    kind: "locked",
    via: "envelope",
    mediaTimeMs,
    confidence: { score: 0.41, margin: 0.08 },
    heardMs: 30_000,
    asrCalls: 0,
    asrErrors: 0,
  },
});

describe("SyncDiagnostics across 'Identify again'", () => {
  it("keeps the wrong lock, the rejection and the new session in one report", () => {
    const d = new SyncDiagnostics();
    d.probe(checkpoint(30_000));
    d.probe(locked(1_830_000));
    d.probe({ kind: "relocated", via: "asr", offsetMs: 12_000, mediaTimeMs: 1_900_000 });
    d.reject(1_905_000);
    const second = d.startSession();
    second(checkpoint(30_000, true));

    const s = d.snapshot();
    expect(s.session).toBe(2);
    expect(s.result).toBeNull();
    expect(s.checkpoints).toHaveLength(1);
    expect(s.earlier.map((e) => e.session)).toEqual([1]);
    expect(s.earlier[0]?.result?.kind).toBe("locked");
    expect(s.timeline.map((e) => e.kind)).toEqual(["lock", "relocated", "reject"]);
    expect(s.timeline[0]).toMatchObject({ session: 1, mediaTimeMs: 1_830_000, margin: 0.08 });

    const report = formatReport(s);
    expect(report).toContain("#1 lock via envelope at 30:30 after 30s (score 0.41, margin 0.080)");
    expect(report).toContain("#1 relocated via asr to 31:40 (+12s)");
    expect(report).toContain("#1 rejected by the learner at 31:45");
    expect(report).toContain("earlier session #1: result: locked via envelope at 30:30");
    expect(report).toContain("→ listen (held: rejected position)");
  });

  it("ignores late events from a stopped session", () => {
    const d = new SyncDiagnostics();
    d.startSession();
    d.probe(locked(60_000)); // session 1 ended after its lock was rejected
    expect(d.snapshot().timeline).toEqual([]);
    expect(d.snapshot().result).toBeNull();
  });

  it("records a manual sync that ended a search, and an undecided search", () => {
    const d = new SyncDiagnostics();
    const probe = d.startSession();
    probe({
      kind: "result",
      result: { kind: "undecided", reason: "budget", heardMs: 180_000, asrCalls: 0, asrErrors: 0 },
    });
    d.manualSync();
    const report = formatReport(d.snapshot());
    expect(report).toContain("#2 undecided (budget) after 180s");
    expect(report).toContain("#2 manual sync ended the search");
  });

  it("stays bounded over many re-identifies", () => {
    const d = new SyncDiagnostics();
    let probe = d.probe;
    for (let k = 0; k < 40; k++) {
      probe(checkpoint(30_000));
      probe(locked(k * 60_000));
      d.reject(k * 60_000 + 5_000);
      probe = d.startSession();
    }
    const s = d.snapshot();
    expect(s.timeline).toHaveLength(DIAGNOSTICS_LIMITS.timeline);
    expect(s.earlier).toHaveLength(DIAGNOSTICS_LIMITS.earlierSessions);
    expect(s.earlier.map((e) => e.session)).toEqual([39, 40]);
    expect(s.session).toBe(41);
  });
});
