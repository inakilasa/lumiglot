/** A larger difference between expected and reported video time is a seek: start again. */
const JUMP_MS = 250;

/**
 * Speech activity laid out on a VIDEO's clock (M8-T4): each frame arrives with the video time it
 * was heard at, or null when the video was not playing steadily (paused, seeking, another speed).
 * Frames that continue the run are appended; a pause simply resumes where it stopped (the video
 * time did not move); a jump (seek) starts a new run. Keeps at most `maxMs` of the newest frames.
 */
export class ActivityRun {
  private values: number[] = [];
  private start = 0;
  private runs = 0;
  /** Frames dropped from the front of this run (kept for `totalMs`). */
  private dropped = 0;

  constructor(
    private readonly frameMs = 20,
    private readonly maxMs = 60_000,
  ) {
    if (!(frameMs > 0 && maxMs >= frameMs)) throw new RangeError("ActivityRun: bad frame or size");
  }

  /** Video time (ms) of the first kept frame. */
  get startMs(): number {
    return this.start;
  }

  /** Ms of activity kept (at most `maxMs`). */
  get heardMs(): number {
    return this.values.length * this.frameMs;
  }

  /** Ms heard since the current run started, the dropped front included (for checkpoints). */
  get totalMs(): number {
    return (this.dropped + this.values.length) * this.frameMs;
  }

  activity(): Float32Array {
    return Float32Array.from(this.values);
  }

  /** Changes each time a new run starts (a seek, a reset). */
  get generation(): number {
    return this.runs;
  }

  reset(): void {
    this.values = [];
    this.dropped = 0;
    this.runs++;
  }

  /** One frame heard at video time `videoMs` (null: not steady playback, the frame is dropped). */
  push(videoMs: number | null, value: number): void {
    if (videoMs === null || !Number.isFinite(videoMs) || !Number.isFinite(value)) return;
    const v = Math.min(1, Math.max(0, value));
    const drift = videoMs - (this.start + this.values.length * this.frameMs);
    if (this.values.length === 0 || Math.abs(drift) >= JUMP_MS) {
      this.values = [v];
      this.dropped = 0;
      this.start = videoMs;
      this.runs++;
    } else if (drift <= -this.frameMs / 2) {
      return; // clock jitter: this moment is already counted
    } else {
      // Frames lost on the way (or jitter forward): hold the last value over the gap.
      const missing = Math.round(drift / this.frameMs);
      for (let i = 0; i < missing; i++) this.values.push(this.values.at(-1) ?? 0);
      this.values.push(v);
    }
    const extra = this.values.length - Math.floor(this.maxMs / this.frameMs);
    if (extra > 0) {
      this.values.splice(0, extra);
      this.dropped += extra;
      this.start += extra * this.frameMs;
    }
  }
}
