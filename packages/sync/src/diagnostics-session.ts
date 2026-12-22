import type {
  AsrReason,
  AsrSkip,
  LocateResult,
  ProbeAsr,
  ProbeCheckpoint,
  ProbeEvent,
} from "./engine-types";

/** Bounds: a long session keeps only this much (memory, and a report that fits a chat). */
export const DIAGNOSTICS_LIMITS = {
  checkpoints: 12,
  asr: 8,
  levels: 30,
  envEntries: 16,
  /** Locks, rejections, relocations: across sessions, newest kept. */
  timeline: 20,
  /** Sessions before the current one kept whole (the wrong lock's checkpoints, M7b-T5). */
  earlierSessions: 2,
};

export type AsrLogEntry = ProbeAsr | { kind: "asr-error"; heardMs: number; message: string };

/** What one locate (one listening session) saw: its checkpoints, ASR answers and result. */
export interface SessionSnapshot {
  /** 1 for the first session, +1 at every "Identify again". */
  session: number;
  checkpoints: readonly ProbeCheckpoint[];
  checkpointCount: number;
  asr: readonly AsrLogEntry[];
  asrStarted: number;
  asrReasons: Readonly<Partial<Record<AsrReason, number>>>;
  asrSkips: Readonly<Partial<Record<AsrSkip, number>>>;
  result: LocateResult | null;
  /** Best envelope margin seen at any checkpoint (null: the aligner always gave up). */
  bestMargin: number | null;
}

export const pushBounded = <T>(list: T[], item: T, max: number) => {
  list.push(item);
  if (list.length > max) list.splice(0, list.length - max);
};

const bump = <K extends string>(counts: Partial<Record<K, number>>, key: K) => {
  counts[key] = (counts[key] ?? 0) + 1;
};

/** Bounded log of one session's locate phase. */
export class SessionLog {
  private checkpoints: ProbeCheckpoint[] = [];
  private checkpointCount = 0;
  private asr: AsrLogEntry[] = [];
  private asrStarted = 0;
  private asrReasons: Partial<Record<AsrReason, number>> = {};
  private asrSkips: Partial<Record<AsrSkip, number>> = {};
  private result: LocateResult | null = null;
  private bestMargin: number | null = null;

  constructor(readonly session: number) {}

  /** Anything worth keeping once a newer session starts. */
  get used(): boolean {
    return this.checkpointCount > 0 || this.asrStarted > 0 || this.result !== null;
  }

  /** Locate-phase events (levels and relocations are kept by `SyncDiagnostics`). */
  record(event: ProbeEvent): void {
    if (event.kind === "checkpoint") this.onCheckpoint(event);
    else if (event.kind === "asr-start") this.asrStarted++;
    else if (event.kind === "asr-skipped") bump(this.asrSkips, event.why);
    else if (event.kind === "result") this.result = event.result;
    else if (event.kind === "asr" || event.kind === "asr-error") {
      if (event.kind === "asr") bump(this.asrReasons, event.reason);
      pushBounded(this.asr, event, DIAGNOSTICS_LIMITS.asr);
    }
  }

  snapshot(): SessionSnapshot {
    return {
      session: this.session,
      checkpoints: [...this.checkpoints],
      checkpointCount: this.checkpointCount,
      asr: [...this.asr],
      asrStarted: this.asrStarted,
      asrReasons: { ...this.asrReasons },
      asrSkips: { ...this.asrSkips },
      result: this.result,
      bestMargin: this.bestMargin,
    };
  }

  private onCheckpoint(event: ProbeCheckpoint): void {
    this.checkpointCount++;
    pushBounded(this.checkpoints, event, DIAGNOSTICS_LIMITS.checkpoints);
    if (event.margin !== null && (this.bestMargin === null || event.margin > this.bestMargin))
      this.bestMargin = event.margin;
  }
}
