import type {
  AsrReason,
  AsrSkip,
  LocateResult,
  ProbeAsr,
  ProbeCheckpoint,
  ProbeEvent,
} from "./engine-types";

/** Bounds: a long session keeps only this much (memory, and a report that fits a chat). */
export const DIAGNOSTICS_LIMITS = { checkpoints: 12, asr: 8, levels: 30, envEntries: 16 };

export interface LevelSummary {
  blocks: number;
  /** Mean RMS level (dBFS) over all blocks, loudest peak, blocks that reached -1 dBFS. */
  meanRmsDbfs: number;
  maxPeakDbfs: number;
  clippedBlocks: number;
  /** Mean share of speech frames (0..1). */
  meanSpeechShare: number;
}

export type AsrLogEntry = ProbeAsr | { kind: "asr-error"; heardMs: number; message: string };

export interface DiagnosticsSnapshot {
  /** Device facts the app adds (mic settings the browser applied, model status). Text only. */
  environment: Readonly<Record<string, string>>;
  /** Newest last. */
  levels: readonly Extract<ProbeEvent, { kind: "level" }>[];
  levelSummary: LevelSummary | null;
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

const push = <T>(list: T[], item: T, max: number) => {
  list.push(item);
  if (list.length > max) list.splice(0, list.length - max);
};

/** Report lines stay lines: untrusted values (a track language) cannot add their own. */
const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

const bump = <K extends string>(counts: Partial<Record<K, number>>, key: K) => {
  counts[key] = (counts[key] ?? 0) + 1;
};

/**
 * Collects `SyncProbe` events of one listening session for the diagnostics view (M7b-T3).
 * Bounded, numbers and capped transcript text only. `probe` is what `locate` gets.
 */
export class SyncDiagnostics {
  private environment: Record<string, string> = {};
  private levels: Extract<ProbeEvent, { kind: "level" }>[] = [];
  private levelTotals = { blocks: 0, rms: 0, peak: -120, clipped: 0, speech: 0 };
  private checkpoints: ProbeCheckpoint[] = [];
  private checkpointCount = 0;
  private asr: AsrLogEntry[] = [];
  private asrStarted = 0;
  private asrReasons: Partial<Record<AsrReason, number>> = {};
  private asrSkips: Partial<Record<AsrSkip, number>> = {};
  private result: LocateResult | null = null;
  private bestMargin: number | null = null;

  readonly probe = (event: ProbeEvent): void => {
    if (event.kind === "level") this.onLevel(event);
    else if (event.kind === "checkpoint") this.onCheckpoint(event);
    else if (event.kind === "asr-start") this.asrStarted++;
    else if (event.kind === "asr-skipped") bump(this.asrSkips, event.why);
    else if (event.kind === "result") this.result = event.result;
    else {
      if (event.kind === "asr") bump(this.asrReasons, event.reason);
      push(this.asr, event, DIAGNOSTICS_LIMITS.asr);
    }
  };

  /** Adds device facts (values are stringified and capped). */
  setEnvironment(entries: Readonly<Record<string, string | number | boolean>>): void {
    for (const [key, value] of Object.entries(entries)) {
      if (!(key in this.environment) && this.envSize() >= DIAGNOSTICS_LIMITS.envEntries) continue;
      this.environment[oneLine(key).slice(0, 40)] = oneLine(String(value)).slice(0, 80);
    }
  }

  snapshot(): DiagnosticsSnapshot {
    return {
      environment: { ...this.environment },
      levels: [...this.levels],
      levelSummary: this.levelSummary(),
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

  private envSize(): number {
    return Object.keys(this.environment).length;
  }

  private onLevel(event: Extract<ProbeEvent, { kind: "level" }>): void {
    push(this.levels, event, DIAGNOSTICS_LIMITS.levels);
    const t = this.levelTotals;
    t.blocks++;
    t.rms += event.rmsDbfs;
    t.peak = Math.max(t.peak, event.peakDbfs);
    t.speech += event.speechShare;
    if (event.peakDbfs >= -1) t.clipped++;
  }

  private onCheckpoint(event: ProbeCheckpoint): void {
    this.checkpointCount++;
    push(this.checkpoints, event, DIAGNOSTICS_LIMITS.checkpoints);
    if (event.margin !== null && (this.bestMargin === null || event.margin > this.bestMargin))
      this.bestMargin = event.margin;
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
