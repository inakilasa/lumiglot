// The learner's own file as the box's subtitle source, on the page's own video clock (M8-T4).
// Times: video = file × scale + offset. Changing the map never touches the file's cues.
import type { Cue } from "@lumiglot/core";
import { applyTimeMap, lastStartedCueIndex } from "@lumiglot/subtitles";
import { fitTwoLocks, type TabLockPoint } from "@lumiglot/sync";
import {
  IDENTITY_MAP,
  OWN_LIMITS,
  type OwnRecord,
  type OwnTimeMap,
  timeMapSchema,
} from "../shared/own-subs";

export interface OwnLine {
  id: string;
  text: string;
  /** Video time the line starts at with the current map. */
  startMs: number;
}

const LINES_EACH_SIDE = 6;

const clampOffset = (ms: number) =>
  Math.round(Math.max(-OWN_LIMITS.maxOffsetMs, Math.min(OWN_LIMITS.maxOffsetMs, ms)));

export class OwnTrack {
  private record: OwnRecord | null = null;
  private mapped: Cue[] = [];
  private readonly listeners = new Set<() => void>();

  get current(): OwnRecord | null {
    return this.record;
  }

  get map(): OwnTimeMap {
    return this.record?.map ?? IDENTITY_MAP;
  }

  /** Cues on the video clock. */
  cues(): readonly Cue[] {
    return this.mapped;
  }

  set(record: OwnRecord | null): void {
    this.record = record;
    this.remap();
  }

  setMap(map: OwnTimeMap, lastLock?: TabLockPoint): void {
    if (!this.record) return;
    const valid = timeMapSchema.safeParse({ ...map, offsetMs: clampOffset(map.offsetMs) });
    if (!valid.success) return;
    this.record = { ...this.record, map: valid.data, ...(lastLock ? { lastLock } : {}) };
    this.remap();
  }

  /** −/+ by hand: later is positive. */
  nudge(deltaMs: number): void {
    this.setMap({ ...this.map, offsetMs: this.map.offsetMs + deltaMs });
  }

  /** "This line is being said now": the line starts at `videoMs`. */
  lineNow(id: string, videoMs: number): boolean {
    const cue = this.record?.cues.find((c) => c.id === id);
    if (!cue) return false;
    this.setMap({ ...this.map, offsetMs: videoMs - cue.startMs * this.map.scale });
    return true;
  }

  /**
   * A lock heard at `videoMs` with this map. With an earlier lock far enough away, both measure the
   * frame-rate ratio too; otherwise only this one counts.
   */
  applyLock(found: OwnTimeMap, videoMs: number): OwnTimeMap {
    const point = {
      videoMs,
      fileMs: Math.max(0, Math.round((videoMs - found.offsetMs) / found.scale)),
    };
    const older = this.record?.lastLock;
    const both = older ? fitTwoLocks(older, point) : undefined;
    this.setMap(both ?? found, point);
    return this.map;
  }

  /** Lines around the video time, and which one is next (for "this line is being said now"). */
  linesAround(videoMs: number): { lines: OwnLine[]; next: number } {
    const index = Math.max(0, lastStartedCueIndex(this.mapped, videoMs));
    let next = this.mapped.findIndex((c) => c.startMs > videoMs);
    if (next < 0) next = this.mapped.length - 1;
    const from = Math.max(0, Math.min(index, next) - LINES_EACH_SIDE);
    const to = Math.min(this.mapped.length, next + LINES_EACH_SIDE + 1);
    const lines = this.mapped
      .slice(from, to)
      .map((c) => ({ id: c.id, text: c.text, startMs: c.startMs }));
    return { lines, next: next - from };
  }

  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private remap(): void {
    this.mapped = this.record ? applyTimeMap(this.record.cues, this.record.map) : [];
    for (const listener of [...this.listeners]) listener();
  }
}
