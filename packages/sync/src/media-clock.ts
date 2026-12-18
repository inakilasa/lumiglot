/**
 * Film time as a function of audio heard (ms of mic audio since following started). Runs at
 * `rate` film ms per heard ms (1 until a rate drift is measured, M5-T4d) from an anchor; a
 * correction shifts the anchor, a pause freezes it, a resume re-anchors it (the rate stays).
 * Heard time is the timeline every check uses, so the clock lives on it too.
 */
export class MediaClock {
  private anchorHeardMs: number;
  private anchorMediaMs: number;
  private frozen = false;
  private since: number;
  private speed = 1;
  private moves = 0;
  private lastFreeze: { heardMs: number; mediaMs: number } | undefined;

  constructor(heardMs: number, mediaMs: number) {
    if (!(Number.isFinite(heardMs) && Number.isFinite(mediaMs)))
      throw new RangeError("MediaClock: anchor must be finite");
    this.anchorHeardMs = heardMs;
    this.anchorMediaMs = mediaMs;
    this.since = heardMs;
  }

  /** Film ms per heard ms. */
  get rate(): number {
    return this.speed;
  }

  get paused(): boolean {
    return this.frozen;
  }

  /** Heard time since which the clock has run without a freeze: windows must start after it. */
  get runningSinceMs(): number {
    return this.since;
  }

  /** Changes whenever the clock is shifted, re-rated, frozen or resumed. */
  get version(): number {
    return this.moves;
  }

  /** Where the clock last froze (heard ms, film ms); undefined if it never did. */
  get frozeAt(): { heardMs: number; mediaMs: number } | undefined {
    return this.lastFreeze;
  }

  /** Film time when `heardMs` of audio had been heard (the frozen time while paused). */
  mediaAt(heardMs: number): number {
    if (this.frozen) return this.anchorMediaMs;
    return this.anchorMediaMs + (heardMs - this.anchorHeardMs) * this.speed;
  }

  /** The film is `offsetMs` later than the clock said (negative: earlier). */
  shift(offsetMs: number): void {
    if (this.frozen) throw new Error("MediaClock: cannot correct a paused clock");
    this.anchorMediaMs += offsetMs;
    this.moves++;
  }

  /** From `heardMs` on, the film is at `mediaMs` and runs at `rate`. */
  setRate(heardMs: number, mediaMs: number, rate: number): void {
    if (this.frozen) throw new Error("MediaClock: cannot change the rate of a paused clock");
    if (!(Number.isFinite(rate) && rate > 0 && Number.isFinite(mediaMs)))
      throw new RangeError("MediaClock: rate must be finite and positive");
    this.anchorHeardMs = heardMs;
    this.anchorMediaMs = mediaMs;
    this.speed = rate;
    this.moves++;
  }

  /** The film stopped when `heardMs` had been heard; the clock shows that time until `resume`. */
  freeze(heardMs: number): void {
    const mediaMs = this.mediaAt(heardMs);
    this.lastFreeze = { heardMs, mediaMs };
    this.frozen = true;
    this.anchorMediaMs = mediaMs;
    this.moves++;
  }

  /** The film was at `mediaMs` when `heardMs` had been heard, and plays on from there. */
  resume(heardMs: number, mediaMs: number): void {
    this.frozen = false;
    this.anchorHeardMs = heardMs;
    this.anchorMediaMs = mediaMs;
    this.since = heardMs;
    this.moves++;
  }
}
