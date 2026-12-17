/**
 * Film time as a function of audio heard (ms of mic audio since following started). Runs at
 * rate 1 from an anchor; a correction shifts the anchor, a pause freezes it, a resume
 * re-anchors it. Heard time is the timeline every check uses, so the clock lives on it too.
 */
export class MediaClock {
  private anchorHeardMs: number;
  private anchorMediaMs: number;
  private frozen = false;
  private since: number;

  constructor(heardMs: number, mediaMs: number) {
    if (!(Number.isFinite(heardMs) && Number.isFinite(mediaMs)))
      throw new RangeError("MediaClock: anchor must be finite");
    this.anchorHeardMs = heardMs;
    this.anchorMediaMs = mediaMs;
    this.since = heardMs;
  }

  get paused(): boolean {
    return this.frozen;
  }

  /** Heard time since which the clock has run without a freeze: windows must start after it. */
  get runningSinceMs(): number {
    return this.since;
  }

  /** Film time when `heardMs` of audio had been heard (the frozen time while paused). */
  mediaAt(heardMs: number): number {
    if (this.frozen) return this.anchorMediaMs;
    return this.anchorMediaMs + (heardMs - this.anchorHeardMs);
  }

  /** The film is `offsetMs` later than the clock said (negative: earlier). */
  shift(offsetMs: number): void {
    if (this.frozen) throw new Error("MediaClock: cannot correct a paused clock");
    this.anchorMediaMs += offsetMs;
  }

  /** The film stopped at `mediaMs`; the clock shows it until `resume`. */
  freeze(mediaMs: number): void {
    this.frozen = true;
    this.anchorMediaMs = mediaMs;
  }

  /** The film was at `mediaMs` when `heardMs` had been heard, and plays on from there. */
  resume(heardMs: number, mediaMs: number): void {
    this.frozen = false;
    this.anchorHeardMs = heardMs;
    this.anchorMediaMs = mediaMs;
    this.since = heardMs;
  }
}
