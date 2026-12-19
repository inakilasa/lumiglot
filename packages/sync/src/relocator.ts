import type { Cue } from "@lumiglot/core";
import { type AsrPick, type AsrQuestion, answerAsr, corroborate } from "./asr-confirm";
import { Listener } from "./listener";
import type { LockPolicyOptions } from "./lock-policy";

/** Shortest ASR window worth sending (as in `locate`: shorter = too few words to judge). */
const MIN_ASR_MS = 2_000;

export interface RelocatorSetup {
  sampleRate: number;
  cues: readonly Cue[];
  /** Audio heard by the follow loop (ms, sample-exact) when the search started. */
  startHeardMs: number;
  /** Film time on the clock at `startHeardMs`, and the clock's rate (film ms per heard ms). */
  centerMs: number;
  rate: number;
  /** A lock counts only this close (ms) to where the clock puts the film at the same moment. */
  rangeMs: number;
  /** Audio (ms) the search may listen to before it gives up. */
  budgetMs: number;
  /** Audio per transcription. */
  asrWindowMs: number;
  /** ADR-0003 lock policy (defaults: `DEFAULT_LOCK_POLICY`, as in `locate`). */
  policy?: Partial<LockPolicyOptions>;
}

/** A lock: the film was at `mediaMs` when the follow loop had heard `heardMs`. */
export interface RelocatorLock {
  kind: "lock";
  mediaMs: number;
  heardMs: number;
  via: "envelope" | "asr";
}

/**
 * What a step found: a lock, a question for ASR (ambiguous peaks; `heardMs` on the follow
 * loop's timeline), or the budget ran out.
 */
export type RelocatorStep =
  RelocatorLock | { kind: "ask"; question: AsrQuestion } | { kind: "expired" };

/**
 * A narrowed `locate` inside the follow loop (M5-T4f): the `Listener` of `SyncEngine.locate`
 * (same ADR-0003 lock policy and ADR-0004 ASR rules), fed with the audio heard from the moment
 * the follow loop got `lost`, whose locks count only within `rangeMs` of the clock.
 *
 * The envelope is still aligned against the whole film: the margin gate (0.05) is calibrated on
 * the best rival of the whole film, and against the few rivals of a few minutes a chance peak
 * passes it easily when the film is not in the range at all (ADR-0003 "Search on lost").
 * Synchronous and pure: the caller feeds chunks, asks the questions and passes the transcripts.
 */
export class Relocator {
  private readonly listener: Listener;
  private weakPick: AsrPick | undefined;

  constructor(private readonly setup: RelocatorSetup) {
    this.listener = new Listener({
      sampleRate: setup.sampleRate,
      cues: setup.cues,
      searchFromMs: 0,
      searchToMs: setup.cues.reduce((end, cue) => Math.max(end, cue.endMs), 0),
      policy: setup.policy ?? {},
      maxAsrMs: setup.asrWindowMs,
    });
  }

  push(chunk: Float32Array): void {
    this.listener.push(chunk);
  }

  /** Runs the lock policy at its checkpoints; undefined = keep listening. */
  check(): RelocatorStep | undefined {
    const checkpoint = this.listener.check();
    const start = this.setup.startHeardMs;
    if (checkpoint?.kind === "lock") {
      const lock = { mediaMs: checkpoint.mediaEndMs, heardMs: start + checkpoint.heardMs };
      if (this.near(lock.mediaMs, lock.heardMs)) return { kind: "lock", ...lock, via: "envelope" };
    }
    if (this.listener.heardMs >= this.setup.budgetMs) return { kind: "expired" };
    if (checkpoint?.kind !== "confirm") return undefined;
    const asked = this.listener.question(checkpoint, this.setup.asrWindowMs);
    const question = { ...asked, heardMs: start + asked.heardMs };
    const { windowMs, heardMs } = question;
    if (windowMs < MIN_ASR_MS) return undefined;
    // Only worth a transcription if the words may put the film in the range.
    if (!question.persistent.some((s) => this.near(s + windowMs, heardMs))) return undefined;
    return { kind: "ask", question };
  }

  /**
   * The transcript of a question from `check`: a lock when it picks a persistent peak in the
   * range strongly, or weakly twice at the same place (as `locate` does); else keep listening.
   */
  answer(question: AsrQuestion, transcript: string): { lock?: RelocatorLock; score: number } {
    const answer = answerAsr(question, transcript, this.setup.cues);
    const score = answer.score;
    if (answer.mediaEndMs === null) return { score };
    const pick = { mediaEndMs: answer.mediaEndMs, heardMs: question.heardMs, score };
    const { lock, pending } = corroborate(pick, this.weakPick);
    this.weakPick = pending;
    if (!lock || !this.near(pick.mediaEndMs, pick.heardMs)) return { score };
    return {
      lock: { kind: "lock", mediaMs: pick.mediaEndMs, heardMs: pick.heardMs, via: "asr" },
      score,
    };
  }

  /** Film time `mediaMs` at heard `heardMs` is within the range around the clock. */
  private near(mediaMs: number, heardMs: number): boolean {
    const { centerMs, rate, startHeardMs, rangeMs } = this.setup;
    return Math.abs(mediaMs - (centerMs + (heardMs - startHeardMs) * rate)) <= rangeMs;
  }
}
