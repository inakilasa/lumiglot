import type { Cue } from "@lumiglot/core";
import {
  agreeOffset,
  LOST_AFTER_MISMATCHES,
  nextSuspect,
  relocation,
  resumeMediaMs,
  type Suspect,
  speechOnset,
  trustAfter,
} from "./follow-policy";
import {
  type FollowSettings,
  FRAME_MS,
  ONSET_SCAN_MS,
  ONSET_STEP_MS,
  RESUME_MAX_GAP_MS,
  RESUME_SPEECH_MS,
  verifySettings,
} from "./follow-settings";
import type { FollowEventBody, RelocatedVia } from "./follow-types";
import { MediaClock } from "./media-clock";
import { DEFAULT_PAUSE_OPTIONS, lastSpeechEnd, type PauseOptions, pauseEvidence } from "./pause";
import { RateTracker, stretchActivity } from "./rate-drift";
import { TailBuffer } from "./tail-buffer";
import { SpeechDetector, smoothActivity } from "./vad";
import { type Verification, verifyLock } from "./verify";

/**
 * The streaming half of `SyncEngine.follow`: VAD on every chunk, the media clock on the heard
 * timeline, pause checks every few seconds, re-checks every `checkEveryMs`. Synchronous.
 */
export class Follower {
  private readonly vad: SpeechDetector;
  private readonly frames: TailBuffer;
  protected clock: MediaClock | undefined;
  private samples = 0;
  private wallAtLastChunk = 0;
  protected pending: number | undefined;
  protected wide = false;
  /**
   * Pause checks need a right lock (a wrong one expects speech at the wrong moments: ADR-0003
   * "Follow loop"). Given by a narrow confirm or a correction; withdrawn by a mismatch, an
   * ambiguous re-check or a resume (its position is a guess).
   */
  protected trusted = false;
  /** Where the last mismatch put the film: the next re-check may confirm it (M5-T4c). */
  protected suspect: Suspect | undefined;
  protected mismatchesInRow = 0;
  /** Where re-checks put the film since the clock last froze (rate drift, M5-T4d). */
  protected readonly rates = new RateTracker();
  private nextVerifyMs: number;
  private nextPauseMs: number;
  private nextOnsetMs = 0;
  private scanFromMs = 0;
  /** End of the last speech heard (heard ms), tracked across the overlapping pause windows. */
  private lastSpeechMs = 0;
  private readonly pauseOptions: PauseOptions;
  corrections = 0;
  relocations = 0;
  pauses = 0;
  rateChanges = 0;

  constructor(
    protected readonly sampleRate: number,
    protected readonly cues: readonly Cue[],
    protected readonly o: FollowSettings,
  ) {
    this.vad = new SpeechDetector(sampleRate);
    this.pauseOptions = { ...DEFAULT_PAUSE_OPTIONS, ...o.pause, frameMs: FRAME_MS };
    const keepMs = Math.max(o.windowMs, o.pauseWindowMs, ONSET_SCAN_MS);
    this.frames = new TailBuffer(Math.ceil(keepMs / FRAME_MS) + 1);
    this.nextVerifyMs = o.warmupMs + o.windowMs;
    this.nextPauseMs = o.warmupMs + o.pauseWindowMs / 2;
  }

  get heardMs(): number {
    return (this.samples * 1000) / this.sampleRate;
  }

  get paused(): boolean {
    return this.clock?.paused ?? false;
  }

  get rate(): number {
    return this.clock?.rate ?? 1;
  }

  /** Film time at wall time `nowMs`: the lock before any audio, frozen while paused. */
  mediaTimeMs(nowMs: number): number {
    const { lock } = this.o;
    if (!this.clock) return lock.mediaTimeMs + (nowMs - lock.atMs);
    if (this.clock.paused) return this.clock.mediaAt(this.heardMs);
    return this.clock.mediaAt(this.heardMs) + (nowMs - this.wallAtLastChunk) * this.clock.rate;
  }

  /** `nowMs`: wall time this chunk arrived (its last sample was heard then). */
  push(chunk: Float32Array, nowMs: number): void {
    this.samples += chunk.length;
    this.wallAtLastChunk = nowMs;
    this.clock ??= new MediaClock(this.heardMs, this.mediaTimeMs(nowMs)); // from the lock
    this.frames.push(this.vad.push(chunk));
    const clock = this.clock;
    const heard = this.frameEndMs;
    if (clock.paused) {
      if (heard >= this.nextOnsetMs) this.tryResume(clock, heard);
      return;
    }
    if (heard >= this.nextPauseMs && this.checkPause(clock, heard)) return;
    if (heard >= this.nextVerifyMs) this.verify(clock, heard);
  }

  /** Audio covered by complete VAD frames: where every window ends. */
  protected get frameEndMs(): number {
    return this.frames.total * FRAME_MS;
  }

  /** Audio usable for a window: after the VAD warmed up and since the clock last (re)started. */
  protected usableFromMs(clock: MediaClock): number {
    return Math.max(this.o.warmupMs, clock.runningSinceMs);
  }

  protected activity(windowMs: number): Float32Array {
    return smoothActivity(this.frames.tail(Math.floor(windowMs / FRAME_MS)));
  }

  /** Tracks the last speech heard; true when the clock was frozen. */
  private checkPause(clock: MediaClock, heard: number): boolean {
    this.nextPauseMs = heard + this.o.pauseCheckEveryMs;
    const usableMs = heard - this.usableFromMs(clock);
    const windowMs = Math.floor(Math.min(this.o.pauseWindowMs, usableMs) / FRAME_MS) * FRAME_MS;
    if (windowMs < this.o.pauseWindowMs / 2) return false;
    const startMs = heard - windowMs;
    const activity = this.activity(windowMs);
    const speechEnd = lastSpeechEnd(activity, this.pauseOptions);
    if (speechEnd !== undefined) this.lastSpeechMs = startMs + speechEnd * FRAME_MS;
    if (!this.trusted) return false; // still track the last speech: a later freeze needs it
    const expectedMs = clock.mediaAt(startMs);
    const filmActivity = stretchActivity(activity, clock.rate);
    const evidence = pauseEvidence(filmActivity, this.cues, expectedMs, this.pauseOptions);
    if (evidence.kind !== "paused") return false;
    // The film stopped after the last speech heard (in this window or an earlier one).
    clock.freeze(Math.max(this.lastSpeechMs, this.usableFromMs(clock)));
    this.pending = undefined;
    this.suspect = undefined; // film time no longer runs with heard time: it cannot be moved on
    this.rates.reset(); // nor do the observations before the pause line up with those after
    this.pauses++;
    this.scanFromMs = heard;
    this.nextOnsetMs = heard + ONSET_STEP_MS;
    this.emit({ kind: "paused", mediaTimeMs: clock.mediaAt(heard) });
    return true;
  }

  protected tryResume(clock: MediaClock, heard: number): void {
    this.nextOnsetMs = heard + ONSET_STEP_MS;
    const scanMs = Math.min(heard - this.scanFromMs, ONSET_SCAN_MS);
    const { speechThreshold, minSpeechRunMs } = this.pauseOptions;
    const minRun = Math.max(minSpeechRunMs, RESUME_SPEECH_MS) / FRAME_MS;
    const onset = speechOnset(this.activity(scanMs), speechThreshold, minRun);
    if (onset === undefined) return;
    const onsetMs = heard - Math.floor(scanMs / FRAME_MS) * FRAME_MS + onset * FRAME_MS;
    const mediaMs = resumeMediaMs(this.cues, clock.mediaAt(heard), {
      maxGapMs: RESUME_MAX_GAP_MS,
      toleranceMs: this.pauseOptions.toleranceMs,
    });
    clock.resume(onsetMs, mediaMs);
    this.lastSpeechMs = onsetMs;
    this.suspect = undefined;
    this.wide = true;
    this.trusted = false;
    this.nextVerifyMs = this.usableFromMs(clock) + this.o.windowMs;
    this.nextPauseMs = heard + this.o.pauseCheckEveryMs;
    this.emit({ kind: "resumed", mediaTimeMs: clock.mediaAt(heard) });
  }

  /** The re-check's verification (undefined when too little audio was usable). */
  protected verify(clock: MediaClock, heard: number): Verification | undefined {
    const startMs = heard - this.o.windowMs;
    if (startMs < this.usableFromMs(clock)) {
      this.nextVerifyMs = this.usableFromMs(clock) + this.o.windowMs;
      return undefined;
    }
    this.nextVerifyMs = heard + this.o.checkEveryMs;
    // On the film's timeline: the cues are compared frame for frame at the clock's rate.
    const activity = stretchActivity(this.activity(this.o.windowMs), clock.rate);
    const spanMs = activity.length * FRAME_MS;
    const lockStartMs = clock.mediaAt(startMs);
    const settings = verifySettings(this.o, this.wide, clock.rate);
    const verification = verifyLock(activity, this.cues, lockStartMs, settings);
    const mediaTimeMs = clock.mediaAt(heard);
    this.emit({ kind: "checked", verification, wide: this.wide, mediaTimeMs });
    this.rates.observe(verification, lockStartMs, spanMs, (startMs + heard) / 2);
    if (this.adjustRate(clock, heard, mediaTimeMs)) return verification;
    if (this.relocate(clock, activity, verification, startMs, mediaTimeMs)) return verification;
    this.suspect = nextSuspect(this.suspect, verification, spanMs, heard);
    this.act(clock, verification, spanMs, mediaTimeMs);
    return verification;
  }

  /**
   * Takes the rate of the latest observations when they line up off the clock's rate (M5-T4d);
   * the clock jumps onto the fitted line. True when it did.
   */
  private adjustRate(clock: MediaClock, heard: number, mediaTimeMs: number): boolean {
    const fit = this.rates.fit(clock.rate);
    if (!fit) return false;
    const mediaMs = fit.mediaAt(heard);
    clock.setRate(heard, mediaMs, fit.rate);
    this.rateChanges++;
    this.moved(fit.confirmed); // trusted (pause checks) only if a narrow confirm is on the line
    this.emit({
      kind: "rate",
      rate: fit.rate,
      offsetMs: mediaMs - mediaTimeMs,
      mediaTimeMs: mediaMs,
    });
    return true;
  }

  /**
   * Jumps to the suspect of an earlier mismatch when this window (no shared audio) confirms it
   * narrowly and does not confirm the lock. True when the clock moved.
   */
  private relocate(
    clock: MediaClock,
    activity: Float32Array,
    lockCheck: Verification,
    startMs: number,
    mediaTimeMs: number,
  ): boolean {
    const suspect = this.suspect;
    if (!suspect || lockCheck.kind !== "mismatch") return false;
    const suspectStartMs = suspect.mediaMs + (startMs - suspect.heardMs) * clock.rate;
    const narrow = verifySettings(this.o, false, clock.rate);
    const check = verifyLock(activity, this.cues, suspectStartMs, narrow);
    const lockStartMs = clock.mediaAt(startMs);
    const offsetMs = relocation(lockCheck, check, lockStartMs, suspectStartMs, narrow);
    if (offsetMs === undefined) return false;
    this.jump(clock, offsetMs, mediaTimeMs, "envelope");
    return true;
  }

  /** Relocates by `offsetMs`: a fresh position, trusted again only after a confirmed re-check. */
  protected jump(
    clock: MediaClock,
    offsetMs: number,
    mediaTimeMs: number,
    via: RelocatedVia,
  ): void {
    clock.shift(offsetMs);
    this.relocations++;
    this.moved(false);
    this.emit({ kind: "relocated", via, offsetMs, mediaTimeMs: mediaTimeMs + offsetMs });
  }

  /** The clock jumped to a new position: what was pending or suspected referred to the old one. */
  protected moved(trusted: boolean): void {
    this.suspect = undefined;
    this.pending = undefined;
    this.wide = false;
    this.trusted = trusted;
    this.mismatchesInRow = 0;
  }

  private act(clock: MediaClock, v: Verification, spanMs: number, mediaTimeMs: number): void {
    const agreement = agreeOffset(this.pending, v, this.o);
    this.pending = agreement.pending;
    this.trusted = trustAfter(this.trusted, v, verifySettings(this.o, false).maxDriftMs);
    if (agreement.settled) this.wide = false;
    if (v.kind === "confirmed") this.mismatchesInRow = 0;
    if (v.kind === "mismatch") this.onMismatch(v.mediaStartMs + spanMs, mediaTimeMs);
    if (agreement.applyMs === undefined) return;
    clock.shift(agreement.applyMs);
    this.corrections++;
    this.wide = false;
    this.trusted = true;
    this.emit({
      kind: "corrected",
      offsetMs: agreement.applyMs,
      mediaTimeMs: mediaTimeMs + agreement.applyMs,
    });
  }

  /** Reported every time; `lost` once per run of mismatches (reset by a confirm or a jump). */
  private onMismatch(suspectedMediaMs: number, mediaTimeMs: number): void {
    this.mismatchesInRow++;
    this.emit({ kind: "mismatch", suspectedMediaMs, mediaTimeMs });
    if (this.mismatchesInRow === LOST_AFTER_MISMATCHES) this.emit({ kind: "lost", mediaTimeMs });
  }

  /** A throwing listener must not stop following halfway through a decision: errors are dropped. */
  protected emit(event: FollowEventBody): void {
    try {
      this.o.onEvent?.({ ...event, heardMs: this.frameEndMs });
    } catch {
      // the listener's own bug; the clock state is already consistent
    }
  }
}
