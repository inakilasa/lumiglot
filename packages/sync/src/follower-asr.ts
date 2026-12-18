import type { Cue } from "@lumiglot/core";
import {
  type AsrOutcome,
  type FollowAsrQuestion,
  type HypothesisVerdict,
  hypothesisQuestion,
  judgeHypotheses,
  minHypothesisGapMs,
  strongPick,
  verdictName,
} from "./follow-asr";
import { LOST_AFTER_MISMATCHES, type Suspect } from "./follow-policy";
import type { FollowSettings } from "./follow-settings";
import type { FollowAsrCheck } from "./follow-types";
import { Follower } from "./follower";
import type { MediaClock } from "./media-clock";
import { TailBuffer } from "./tail-buffer";
import type { Verification } from "./verify";

/** Stop asking a transcriber that failed this many times in a row (as `locate` does). */
const MAX_ASR_ERRORS = 3;
/** Re-checks a refuted resume may wait through for evidence before the doubt lapses. */
const DOUBT_CHECKS = 2;
/** A transcription still running after this much audio (ms) is abandoned: decide without it. */
const ASR_STALE_MS = 20_000;

/**
 * `Follower` plus ASR (M5-T4e). The envelope loop is unchanged; the words heard only decide
 * between two positions it already names: the lock or a mismatch's suspect (a strong pick, or
 * two disjoint windows agreeing, relocates at once instead of waiting for the next re-check),
 * and after a resume, the resume guess or "the film never paused" (undoes a false pause, e.g.
 * right after an undetected far seek, ADR-0003 "Acting on mismatches" ⁴). One question at a
 * time: `takeQuestion` hands it to the caller, `answer` takes the outcome.
 */
export class AsrFollower extends Follower {
  private readonly pcm: TailBuffer;
  private readonly filmEndMs: number;
  private outbox: FollowAsrQuestion | undefined;
  private inFlight: FollowAsrQuestion | undefined;
  /** The suspect the running question is about: the answer counts only if it is still the one. */
  private askedSuspect: Suspect | undefined;
  private errorsInRow = 0;
  /** After a resume: heard ms where speech came back, until its first ASR window is asked. */
  private resumeOnsetMs: number | undefined;
  /**
   * Clock version when ASR refuted a resume (neither the guess nor "never paused" fits): words
   * not in the subtitles (people in the room) refute too, so the pause is undone only if the
   * next re-check does not confirm the clock either (silent or short re-checks wait, at most
   * `DOUBT_CHECKS` of them; a freeze or a jump ends the doubt).
   */
  private doubt: { version: number; checksLeft: number } | undefined;
  asrCalls = 0;
  asrErrors = 0;
  unpauses = 0;

  constructor(
    sampleRate: number,
    cues: readonly Cue[],
    o: FollowSettings,
    private readonly enabled: boolean,
  ) {
    super(sampleRate, cues, o);
    // Two disjoint windows back from a mismatch, asked up to `ASR_STALE_MS` later (+ a partial frame).
    const keepMs = 2 * o.asrWindowMs + ASR_STALE_MS + 1_000;
    const keep = enabled ? Math.ceil((keepMs * sampleRate) / 1000) : 1;
    this.pcm = new TailBuffer(keep);
    this.filmEndMs = cues.reduce((end, cue) => Math.max(end, cue.endMs), 0);
  }

  override push(chunk: Float32Array, nowMs: number): void {
    if (this.enabled) this.pcm.push(chunk);
    super.push(chunk, nowMs);
    if (this.resumeOnsetMs !== undefined) this.askResume();
  }

  /** The question to transcribe now, if any (handed out once). */
  takeQuestion(): FollowAsrQuestion | undefined {
    const question = this.outbox;
    this.outbox = undefined;
    return question;
  }

  /** The transcriber's outcome for `question` (ignored if it was abandoned meanwhile). */
  answer(question: FollowAsrQuestion, outcome: AsrOutcome): void {
    if (question !== this.inFlight) return;
    this.inFlight = undefined;
    const clock = this.clock;
    if (!clock) return;
    const moot = clock.paused || clock.version !== question.version;
    const verdict = this.judge(outcome, question);
    this.emit({
      kind: "asr",
      check: question.check,
      verdict: verdict ? verdictName(verdict) : "error",
      score: verdict?.score ?? 0,
      moot,
      mediaTimeMs: clock.mediaAt(this.frameEndMs),
    });
    if (!verdict || moot) return;
    if (question.check === "suspect") this.onSuspectAnswer(clock, question, verdict);
    else this.onResumeAnswer(clock, verdict);
  }

  private judge(outcome: AsrOutcome, question: FollowAsrQuestion): HypothesisVerdict | undefined {
    if ("error" in outcome) {
      this.asrErrors++;
      this.errorsInRow++;
      return undefined;
    }
    this.errorsInRow = 0;
    return judgeHypotheses(question, outcome.text, this.cues);
  }

  protected override verify(clock: MediaClock, heard: number): Verification | undefined {
    const verification = super.verify(clock, heard);
    if (verification && this.doubt) this.settleDoubt(clock, verification, this.doubt);
    const suspect = this.suspect;
    // A mismatch of this very re-check (an older suspect was already asked about).
    if (suspect && suspect.age === 0 && suspect.heardMs === heard)
      this.askSuspect(clock, suspect, 0);
    return verification;
  }

  /** A confirm keeps the doubted resume; a mismatch or an ambiguous check undoes the pause. */
  private settleDoubt(
    clock: MediaClock,
    v: Verification,
    doubt: { version: number; checksLeft: number },
  ): void {
    const evidence = v.kind !== "unsure" || v.reason === "ambiguous";
    doubt.checksLeft--;
    if (!evidence && doubt.checksLeft > 0) return; // silent or short: keep doubting
    this.doubt = undefined;
    if (!evidence || v.kind === "confirmed") return;
    if (clock.paused || clock.version !== doubt.version) return;
    this.unpause(clock, true);
  }

  protected override tryResume(clock: MediaClock, heard: number): void {
    super.tryResume(clock, heard);
    if (!clock.paused) this.resumeOnsetMs = clock.runningSinceMs;
  }

  private get canAsk(): boolean {
    if (!this.enabled || this.errorsInRow >= MAX_ASR_ERRORS) return false;
    return !this.inFlight || this.frameEndMs - this.inFlight.heardMs > ASR_STALE_MS;
  }

  /**
   * Lock vs suspect on the `round`-th window back from the mismatch (0: its last `asrWindowMs`;
   * 1: the disjoint one before it). Both are film times at the window start.
   */
  private askSuspect(clock: MediaClock, suspect: Suspect, round: number): void {
    const asrMs = this.o.asrWindowMs;
    const endMs = suspect.heardMs - round * asrMs;
    const startMs = endMs - asrMs;
    const lockStart = clock.mediaAt(startMs);
    const suspectStart = suspect.mediaMs - (suspect.heardMs - startMs) * clock.rate;
    if (Math.abs(suspectStart - lockStart) < minHypothesisGapMs(asrMs)) return;
    if (this.ask(clock, "suspect", round, startMs, [lockStart, suspectStart]))
      this.askedSuspect = suspect;
  }

  /** Once the first window after a resume is heard: resume guess vs "never paused". */
  private askResume(): void {
    const clock = this.clock;
    const onsetMs = this.resumeOnsetMs;
    const froze = clock?.frozeAt;
    if (!clock || onsetMs === undefined || !froze || clock.paused) return;
    if (this.frameEndMs < onsetMs + this.o.asrWindowMs || !this.canAsk) return;
    this.resumeOnsetMs = undefined; // one attempt per resume
    const guessStart = clock.mediaAt(onsetMs);
    const neverPausedStart = froze.mediaMs + (onsetMs - froze.heardMs) * clock.rate;
    if (Math.abs(guessStart - neverPausedStart) < minHypothesisGapMs(this.o.asrWindowMs)) return;
    this.ask(clock, "resume", 0, onsetMs, [guessStart, neverPausedStart]);
  }

  /** Queues the question on heard `[startMs, startMs + asrWindowMs]`; false if not possible. */
  private ask(
    clock: MediaClock,
    check: FollowAsrCheck,
    round: number,
    startMs: number,
    starts: number[],
  ): boolean {
    const asrMs = this.o.asrWindowMs;
    const pcm = this.canAsk ? this.pcmWindow(startMs, startMs + asrMs) : undefined;
    if (!pcm) return false;
    if (this.inFlight) {
      // Abandoned after `ASR_STALE_MS`: a hung transcriber counts as failing, and stops being asked.
      this.asrErrors++;
      this.errorsInRow++;
      this.inFlight = undefined;
      if (this.errorsInRow >= MAX_ASR_ERRORS) return false;
    }
    const filmWindowMs = asrMs * clock.rate;
    const base = hypothesisQuestion(pcm, startMs + asrMs, filmWindowMs, starts, this.filmEndMs);
    const question = { ...base, check, round, version: clock.version };
    this.inFlight = question;
    this.outbox = question;
    this.asrCalls++;
    return true;
  }

  /** PCM heard in `[fromMs, toMs]`, or undefined when it is not (or no longer) buffered. */
  private pcmWindow(fromMs: number, toMs: number): Float32Array | undefined {
    const rate = this.sampleRate / 1000;
    const total = this.pcm.total;
    const from = Math.round(fromMs * rate);
    const to = Math.round(toMs * rate);
    if (from < 0 || to > total || total - from > this.pcm.capacity) return undefined;
    return this.pcm.tail(total - from).slice(0, to - from); // a copy: the question holds only its window
  }

  /**
   * The suspect, strongly or in two disjoint windows → relocate now; the lock, strongly → the
   * mismatch was a chance peak: counts as a confirm (suspect dropped, mismatch count reset).
   * The suspect still counts while an unsure re-check keeps it (it is then an aged copy).
   */
  private onSuspectAnswer(
    clock: MediaClock,
    question: FollowAsrQuestion,
    verdict: HypothesisVerdict,
  ): void {
    const suspect = this.askedSuspect;
    const current = this.suspect;
    const same = current?.heardMs === suspect?.heardMs && current?.mediaMs === suspect?.mediaMs;
    if (!suspect || !current || !same || verdict.kind !== "pick") return;
    if (verdict.index === 0) {
      if (!strongPick(verdict)) return;
      this.suspect = undefined;
      this.mismatchesInRow = 0;
      return;
    }
    if (!strongPick(verdict) && question.round === 0) {
      this.askSuspect(clock, suspect, 1); // weak: the window before must agree
      return;
    }
    const heard = this.frameEndMs;
    const mediaTimeMs = clock.mediaAt(heard);
    const target = suspect.mediaMs + (heard - suspect.heardMs) * clock.rate;
    this.jump(clock, target - mediaTimeMs, mediaTimeMs, "asr");
  }

  /** "Never paused" fits → undo the pause; neither fits → undo it unless the next re-check confirms. */
  private onResumeAnswer(clock: MediaClock, verdict: HypothesisVerdict): void {
    if (verdict.kind === "refuted")
      this.doubt = { version: clock.version, checksLeft: DOUBT_CHECKS };
    if (verdict.kind === "pick" && verdict.index === 1) this.unpause(clock, false);
  }

  /** Back to the clock as if it had never frozen (`lost`: the position is unknown, re-locate). */
  private unpause(clock: MediaClock, lost: boolean): void {
    const froze = clock.frozeAt;
    if (!froze) return;
    const heard = this.frameEndMs;
    const mediaTimeMs = clock.mediaAt(heard);
    const offsetMs = froze.mediaMs + (heard - froze.heardMs) * clock.rate - mediaTimeMs;
    clock.shift(offsetMs);
    this.unpauses++;
    const suspect = this.suspect; // in film time: still where the last mismatch put the film
    const reported = this.mismatchesInRow >= LOST_AFTER_MISMATCHES; // this run of mismatches
    this.moved(false);
    this.suspect = suspect;
    this.emit({ kind: "unpaused", offsetMs, mediaTimeMs: mediaTimeMs + offsetMs });
    // `lost` once per run of mismatches: the re-check that settled the doubt may have raised it.
    if (lost || reported) this.mismatchesInRow = LOST_AFTER_MISMATCHES;
    if (lost && !reported) this.emit({ kind: "lost", mediaTimeMs: mediaTimeMs + offsetMs });
  }
}
