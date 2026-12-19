/** Stop asking a transcriber that failed this many times in a row (as `locate` does). */
export const MAX_ASR_ERRORS = 3;
/** A transcription still running after this much audio (ms) is abandoned: decide without it. */
export const ASR_STALE_MS = 20_000;

/**
 * One transcription at a time for the whole follow loop (suspects, resumes and the narrowed
 * `locate`, M5-T4e/T4f): which question is in flight, abandonment of a stale one (counted as an
 * error), and the error counts that stop asking a failing transcriber.
 */
export class AsrSlot<Q extends { heardMs: number }> {
  private inFlight: Q | undefined;
  private outbox: Q | undefined;
  private errorsInRow = 0;
  calls = 0;
  errors = 0;

  constructor(private readonly enabled: boolean) {}

  /** A question may be asked now (`heardMs`: audio heard so far, in the question's timeline). */
  canAsk(heardMs: number): boolean {
    if (!this.enabled || this.errorsInRow >= MAX_ASR_ERRORS) return false;
    return !this.inFlight || heardMs - this.inFlight.heardMs > ASR_STALE_MS;
  }

  /** Queues `question` (call `canAsk` first); false when an abandoned one made it give up. */
  ask(question: Q): boolean {
    if (this.inFlight) {
      // Abandoned after `ASR_STALE_MS`: a hung transcriber counts as failing, and stops being asked.
      this.failed();
      this.inFlight = undefined;
      if (this.errorsInRow >= MAX_ASR_ERRORS) return false;
    }
    this.inFlight = question;
    this.outbox = question;
    this.calls++;
    return true;
  }

  /** The question to transcribe now, if any (handed out once). */
  take(): Q | undefined {
    const question = this.outbox;
    this.outbox = undefined;
    return question;
  }

  /** True if `question` is the one awaited (then it is settled); false if it was abandoned. */
  settle(question: Q, ok: boolean): boolean {
    if (question !== this.inFlight) return false;
    this.inFlight = undefined;
    if (ok) this.errorsInRow = 0;
    else this.failed();
    return true;
  }

  private failed(): void {
    this.errors++;
    this.errorsInRow++;
  }
}
