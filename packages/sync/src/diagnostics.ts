import {
  DIAGNOSTICS_LIMITS,
  pushBounded,
  SessionLog,
  type SessionSnapshot,
} from "./diagnostics-session";
import type { ProbeEvent, SyncProbe } from "./engine-types";
import type { RelocatedVia } from "./follow-types";

export {
  type AsrLogEntry,
  DIAGNOSTICS_LIMITS,
  type SessionSnapshot,
} from "./diagnostics-session";

export interface LevelSummary {
  blocks: number;
  /** Mean RMS level (dBFS) over all blocks, loudest peak, blocks that reached -1 dBFS. */
  meanRmsDbfs: number;
  maxPeakDbfs: number;
  clippedBlocks: number;
  /** Mean share of speech frames (0..1). */
  meanSpeechShare: number;
}

/**
 * What happened to the film position across sessions (M7b-T5): every lock (or give-up), every
 * follow relocation, every "Identify again" (the position rejected) and every manual sync that
 * ended a search. Numbers only.
 */
export type TimelineEntry =
  | {
      kind: "lock";
      session: number;
      via: "envelope" | "asr";
      mediaTimeMs: number;
      score: number;
      margin: number;
      heardMs: number;
    }
  | { kind: "undecided"; session: number; reason: "ended" | "budget"; heardMs: number }
  | { kind: "relocated"; session: number; via: RelocatedVia; offsetMs: number; mediaTimeMs: number }
  | { kind: "reject"; session: number; mediaTimeMs: number }
  | { kind: "manual"; session: number };

export interface DiagnosticsSnapshot extends SessionSnapshot {
  /** Device facts the app adds (mic settings the browser applied, model status). Text only. */
  environment: Readonly<Record<string, string>>;
  /** Newest last. */
  levels: readonly Extract<ProbeEvent, { kind: "level" }>[];
  levelSummary: LevelSummary | null;
  /** Oldest first, bounded (`DIAGNOSTICS_LIMITS.timeline`). */
  timeline: readonly TimelineEntry[];
  /** Sessions before the current one, oldest first (`DIAGNOSTICS_LIMITS.earlierSessions`). */
  earlier: readonly SessionSnapshot[];
}

/** Report lines stay lines: untrusted values (a track language) cannot add their own. */
const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

/**
 * Collects `SyncProbe` events of the listening sessions for the diagnostics view (M7b-T3).
 * Bounded, numbers and capped transcript text only. `probe` is the first session's; each
 * "Identify again" calls `startSession` for a fresh probe, keeping the earlier sessions.
 */
export class SyncDiagnostics {
  private environment: Record<string, string> = {};
  private levels: Extract<ProbeEvent, { kind: "level" }>[] = [];
  private levelTotals = { blocks: 0, rms: 0, peak: -120, clipped: 0, speech: 0 };
  private current = new SessionLog(1);
  private earlier: SessionLog[] = [];
  private timeline: TimelineEntry[] = [];

  /** The first session's probe. */
  readonly probe: SyncProbe = this.probeFor(1);

  /**
   * A new session starts (after "Identify again"): the current one is kept as an earlier
   * session; events from older probes are ignored from now on.
   */
  startSession(): SyncProbe {
    if (this.current.used)
      pushBounded(this.earlier, this.current, DIAGNOSTICS_LIMITS.earlierSessions);
    this.current = new SessionLog(this.current.session + 1);
    return this.probeFor(this.current.session);
  }

  /** The learner rejected the current position (film time at the tap). */
  reject(mediaTimeMs: number): void {
    this.note({ kind: "reject", session: this.current.session, mediaTimeMs });
  }

  /** A manual sync ended the search: what the learner set wins. */
  manualSync(): void {
    this.note({ kind: "manual", session: this.current.session });
  }

  /** Adds device facts (values are stringified and capped). */
  setEnvironment(entries: Readonly<Record<string, string | number | boolean>>): void {
    for (const [key, value] of Object.entries(entries)) {
      if (!(key in this.environment) && this.envSize() >= DIAGNOSTICS_LIMITS.envEntries) continue;
      this.environment[oneLine(key).slice(0, 40)] = oneLine(String(value)).slice(0, 80);
    }
  }

  snapshot(): DiagnosticsSnapshot {
    return {
      ...this.current.snapshot(),
      environment: { ...this.environment },
      levels: [...this.levels],
      levelSummary: this.levelSummary(),
      timeline: [...this.timeline],
      earlier: this.earlier.map((log) => log.snapshot()),
    };
  }

  private probeFor(session: number): SyncProbe {
    return (event) => {
      if (session !== this.current.session) return; // a stopped session's late event
      if (event.kind === "level") this.onLevel(event);
      else if (event.kind === "relocated") this.note({ ...event, session });
      else {
        this.current.record(event);
        if (event.kind === "result") this.onResult(event.result, session);
      }
    };
  }

  private onResult(result: Extract<ProbeEvent, { kind: "result" }>["result"], session: number) {
    const { heardMs } = result;
    if (result.kind === "undecided")
      this.note({ kind: "undecided", session, reason: result.reason, heardMs });
    else {
      const { via, mediaTimeMs, confidence } = result;
      this.note({ kind: "lock", session, via, mediaTimeMs, ...confidence, heardMs });
    }
  }

  private note(entry: TimelineEntry): void {
    pushBounded(this.timeline, entry, DIAGNOSTICS_LIMITS.timeline);
  }

  private envSize(): number {
    return Object.keys(this.environment).length;
  }

  private onLevel(event: Extract<ProbeEvent, { kind: "level" }>): void {
    pushBounded(this.levels, event, DIAGNOSTICS_LIMITS.levels);
    const t = this.levelTotals;
    t.blocks++;
    t.rms += event.rmsDbfs;
    t.peak = Math.max(t.peak, event.peakDbfs);
    t.speech += event.speechShare;
    if (event.peakDbfs >= -1) t.clipped++;
  }

  private levelSummary(): LevelSummary | null {
    const t = this.levelTotals;
    if (t.blocks === 0) return null;
    return {
      blocks: t.blocks,
      meanRmsDbfs: t.rms / t.blocks,
      maxPeakDbfs: t.peak,
      clippedBlocks: t.clipped,
      meanSpeechShare: t.speech / t.blocks,
    };
  }
}
