import type { Cue } from "@lumiglot/core";
import { agreeOffset, resumeMediaMs, speechOnset } from "./follow-policy";
import {
  DEFAULT_FOLLOW_OPTIONS,
  type FollowEventBody,
  type FollowOptions,
  MAX_CHECK_EVERY_MS,
} from "./follow-types";
import { MediaClock } from "./media-clock";
import { DEFAULT_PAUSE_OPTIONS, lastSpeechEnd, type PauseOptions, pauseEvidence } from "./pause";
import { TailBuffer } from "./tail-buffer";
import { DEFAULT_VAD_OPTIONS, SpeechDetector, smoothActivity } from "./vad";
import {
  DEFAULT_VERIFY_OPTIONS,
  type Verification,
  type VerifyOptions,
  verifyLock,
} from "./verify";

const FRAME_MS = DEFAULT_VAD_OPTIONS.frameMs;
/** While paused, look for speech this often (ms of audio). */
const ONSET_STEP_MS = 500;
/** Longest stretch scanned for the resume at once (older silence was already scanned). */
const ONSET_SCAN_MS = 10_000;
/** Speech needed to call it a resume (longer than a pause check's run: effects are short). */
const RESUME_SPEECH_MS = 500;
/** Wide re-checks search ±(this + 30 s): beyond a minute it is a fresh `locate`, not a re-check. */
const MAX_RESUME_DRIFT_MS = 60_000;
/** No line within this of the freeze point: resume at the freeze point itself. */
const RESUME_MAX_GAP_MS = 30_000;

export type FollowSettings = Required<
  Omit<FollowOptions, "signal" | "verify" | "pause" | "onEvent" | "lock">
> &
  Pick<FollowOptions, "lock" | "verify" | "pause" | "onEvent">;

/**
 * The streaming half of `SyncEngine.follow`: VAD on every chunk, the media clock on the heard
 * timeline, pause checks every few seconds, re-checks every `checkEveryMs`. Synchronous.
 */
export class Follower {
  private readonly vad: SpeechDetector;
  private readonly frames: TailBuffer;
  private clock: MediaClock | undefined;
  private samples = 0;
  private wallAtLastChunk = 0;
  private pending: number | undefined;
  private wide = false;
  /**
   * Pause evidence assumes the lock is right: with a wrong lock the cues expect speech at the
   * wrong moments and a "pause" would freeze the clock farther off (bench: a seek of −20 s
   * right after the lock ended worse than no follow loop in 23 of 30 runs). Trust comes from a
   * re-check confirmed within the narrow band (a wide one up to 10 s off does not count) or an
   * applied correction; a mismatch or a resume (its position is a guess) withdraws it.
   */
  private trusted = false;
  private nextVerifyMs: number;
  private nextPauseMs: number;
  private nextOnsetMs = 0;
  private scanFromMs = 0;
  /** End of the last speech heard (heard ms), tracked across the overlapping pause windows. */
  private lastSpeechMs = 0;
  private readonly pauseOptions: PauseOptions;
  corrections = 0;
  pauses = 0;

  constructor(
    private readonly sampleRate: number,
    private readonly cues: readonly Cue[],
    private readonly o: FollowSettings,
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

  /** Film time at wall time `nowMs`: the lock before any audio, frozen while paused. */
  mediaTimeMs(nowMs: number): number {
    const { lock } = this.o;
    if (!this.clock) return lock.mediaTimeMs + (nowMs - lock.atMs);
    if (this.clock.paused) return this.clock.mediaAt(this.heardMs);
    return this.clock.mediaAt(this.heardMs) + (nowMs - this.wallAtLastChunk);
  }

  /** `nowMs`: wall time this chunk arrived (its last sample was heard then). */
  push(chunk: Float32Array, nowMs: number): void {
    this.samples += chunk.length;
    this.wallAtLastChunk = nowMs;
    this.clock ??= new MediaClock(this.heardMs, this.mediaTimeAtLock(nowMs));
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

  private mediaTimeAtLock(nowMs: number): number {
    return this.o.lock.mediaTimeMs + (nowMs - this.o.lock.atMs);
  }

  /** Audio covered by complete VAD frames: where every window ends. */
  private get frameEndMs(): number {
    return this.frames.total * FRAME_MS;
  }

  /** Audio usable for a window: after the VAD warmed up and since the clock last (re)started. */
  private usableFromMs(clock: MediaClock): number {
    return Math.max(this.o.warmupMs, clock.runningSinceMs);
  }

  private activity(windowMs: number): Float32Array {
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
    const evidence = pauseEvidence(activity, this.cues, expectedMs, this.pauseOptions);
    if (evidence.kind !== "paused") return false;
    // The film stopped after the last speech heard (in this window or an earlier one).
    clock.freeze(clock.mediaAt(Math.max(this.lastSpeechMs, this.usableFromMs(clock))));
    this.pending = undefined;
    this.pauses++;
    this.scanFromMs = heard;
    this.nextOnsetMs = heard + ONSET_STEP_MS;
    this.emit({ kind: "paused", mediaTimeMs: clock.mediaAt(heard) });
    return true;
  }

  private tryResume(clock: MediaClock, heard: number): void {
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
    this.wide = true;
    this.trusted = false;
    this.nextVerifyMs = this.usableFromMs(clock) + this.o.windowMs;
    this.nextPauseMs = heard + this.o.pauseCheckEveryMs;
    this.emit({ kind: "resumed", mediaTimeMs: clock.mediaAt(heard) });
  }

  private verify(clock: MediaClock, heard: number): void {
    const startMs = heard - this.o.windowMs;
    if (startMs < this.usableFromMs(clock)) {
      this.nextVerifyMs = this.usableFromMs(clock) + this.o.windowMs;
      return;
    }
    this.nextVerifyMs = heard + this.o.checkEveryMs;
    const verification = verifyLock(
      this.activity(this.o.windowMs),
      this.cues,
      clock.mediaAt(startMs),
      verifySettings(this.o, this.wide),
    );
    const mediaTimeMs = clock.mediaAt(heard);
    this.emit({ kind: "checked", verification, wide: this.wide, mediaTimeMs });
    this.act(clock, verification, heard - startMs, mediaTimeMs);
  }

  private get narrowDriftMs(): number {
    return this.o.verify?.maxDriftMs ?? DEFAULT_VERIFY_OPTIONS.maxDriftMs;
  }

  private act(clock: MediaClock, v: Verification, windowMs: number, mediaTimeMs: number): void {
    const agreement = agreeOffset(this.pending, v, this.o);
    this.pending = agreement.pending;
    if (v.kind === "mismatch") this.trusted = false;
    if (v.kind === "confirmed" && Math.abs(v.offsetMs) <= this.narrowDriftMs) this.trusted = true;
    if (agreement.settled) this.wide = false;
    if (v.kind === "mismatch")
      this.emit({ kind: "mismatch", suspectedMediaMs: v.mediaStartMs + windowMs, mediaTimeMs });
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

  /** A throwing listener must not stop following halfway through a decision: errors are dropped. */
  private emit(event: FollowEventBody): void {
    try {
      this.o.onEvent?.({ ...event, heardMs: this.frameEndMs });
    } catch {
      // the listener's own bug; the clock state is already consistent
    }
  }
}

/** Defaults filled in and checked; throws `RangeError` on nonsense. */
export function followSettings(options: FollowOptions): FollowSettings {
  const o = { ...DEFAULT_FOLLOW_OPTIONS, ...options };
  const finite = [
    o.lock.mediaTimeMs,
    o.lock.atMs,
    o.checkEveryMs,
    o.windowMs,
    o.deadBandMs,
    o.agreeMs,
    o.resumeDriftMs,
    o.pauseCheckEveryMs,
    o.pauseWindowMs,
    o.warmupMs,
  ].every(Number.isFinite);
  const valid =
    finite &&
    o.windowMs >= 10_000 &&
    o.windowMs <= 120_000 &&
    o.checkEveryMs >= o.windowMs &&
    o.checkEveryMs <= MAX_CHECK_EVERY_MS &&
    o.deadBandMs >= 0 &&
    o.agreeMs >= 0 &&
    o.resumeDriftMs >= 0 &&
    o.resumeDriftMs <= MAX_RESUME_DRIFT_MS &&
    o.pauseCheckEveryMs >= 1_000 &&
    o.pauseCheckEveryMs <= o.pauseWindowMs && // windows overlap: no audio escapes the last-speech tracking
    o.pauseWindowMs >= 2_000 &&
    o.pauseWindowMs <= 120_000 &&
    o.warmupMs >= 0;
  const verify = { ...DEFAULT_VERIFY_OPTIONS, ...o.verify };
  // A dead-band wider than the drift band would never let a correction through.
  if (!valid || o.windowMs < verify.minWindowMs || o.deadBandMs > verify.maxDriftMs)
    throw new RangeError("SyncEngine.follow: invalid options (see FollowOptions)");
  // Throws now (RangeError) rather than mid-stream on bad verify / pause options.
  verifyLock(new Float32Array(0), [], 0, verifySettings(o, false));
  verifyLock(new Float32Array(0), [], 0, verifySettings(o, true));
  pauseEvidence(new Float32Array(0), [], 0, { ...o.pause, frameMs: FRAME_MS });
  return o;
}

/** Re-check options; `wide` right after a resume (its position is a guess). */
function verifySettings(o: FollowSettings, wide: boolean): VerifyOptions {
  const base = { ...DEFAULT_VERIFY_OPTIONS, ...o.verify, frameMs: FRAME_MS };
  if (!wide) return base;
  const maxDriftMs = Math.max(base.maxDriftMs, o.resumeDriftMs);
  return { ...base, maxDriftMs, contextMs: Math.max(base.contextMs, maxDriftMs + 30_000) };
}
