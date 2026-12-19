import type { Cue } from "@lumiglot/core";
import type { AsrOutcome, FollowAsrQuestion } from "./follow-asr";
import type { FollowSettings } from "./follow-settings";
import type { FollowEventBody, SearchOutcome } from "./follow-types";
import { AsrFollower } from "./follower-asr";
import { Relocator, type RelocatorLock } from "./relocator";

/**
 * `AsrFollower` plus a search on `lost` (M5-T4f): a narrowed `locate` (`Relocator`) over the
 * clock ± `relocateRangeMs`, fed with the audio heard from then on while the clock runs on. A
 * lock replaces the clock (`relocated`, `via: "locate"`); nothing within `relocateBudgetMs`
 * keeps it. A narrow confirm, any other jump or a pause cancels the search: the clock was right
 * after all, or the film stopped (a lock assumes it played through the whole window).
 */
export class LocatingFollower extends AsrFollower {
  private search: Relocator | undefined;
  searches = 0;

  constructor(sampleRate: number, cues: readonly Cue[], o: FollowSettings, asr: boolean) {
    super(sampleRate, cues, o, asr);
  }

  override push(chunk: Float32Array, nowMs: number): void {
    const running = this.search;
    super.push(chunk, nowMs);
    // A search started by this very chunk listens from the next one on.
    if (!running || this.search !== running) return;
    running.push(chunk);
    this.step(running);
  }

  override answer(question: FollowAsrQuestion, outcome: AsrOutcome): void {
    if (question.check !== "locate") {
      super.answer(question, outcome);
      return;
    }
    if (!this.slot.settle(question, !("error" in outcome))) return;
    const search = this.search;
    // `version` names the search that asked: an answer to an ended one is moot.
    const live = search !== undefined && question.version === this.searches;
    const found = live && "text" in outcome ? search.answer(question, outcome.text) : undefined;
    const lock = found?.lock;
    this.emit({
      kind: "asr",
      check: "locate",
      verdict: "error" in outcome ? "error" : lock ? "other" : "abstain",
      score: found?.score ?? 0,
      moot: !live,
      mediaTimeMs: this.clock?.mediaAt(this.frameEndMs) ?? 0,
    });
    if (lock && search) this.locked(lock);
  }

  /** Watches the decisions of the loop: `lost` starts a search, a confirm or a jump ends it. */
  protected override emit(event: FollowEventBody): void {
    super.emit(event);
    if (event.kind === "lost") this.startSearch();
    else if (this.search && cancelsSearch(event)) this.endSearch("cancelled");
  }

  private startSearch(): void {
    const clock = this.clock;
    const rangeMs = this.o.relocateRangeMs;
    if (!clock || clock.paused || rangeMs === 0 || this.search) return;
    const mediaTimeMs = clock.mediaAt(this.heardMs);
    const fromMs = Math.max(0, mediaTimeMs - rangeMs);
    const toMs = Math.max(fromMs, Math.min(this.filmEndMs, mediaTimeMs + rangeMs));
    this.search = new Relocator({
      sampleRate: this.sampleRate,
      cues: this.cues,
      startHeardMs: this.heardMs,
      centerMs: mediaTimeMs,
      rate: clock.rate,
      rangeMs,
      budgetMs: this.o.relocateBudgetMs,
      asrWindowMs: this.o.asrWindowMs,
    });
    this.searches++;
    this.emit({ kind: "searching", fromMs, toMs, mediaTimeMs });
  }

  private step(search: Relocator): void {
    const step = search.check();
    if (!step) return;
    if (step.kind === "lock") {
      this.locked(step);
      return;
    }
    if (step.kind === "expired") {
      this.endSearch("budget");
      // The clock is kept; a new run of mismatches may raise `lost` and search again.
      this.mismatchesInRow = 0;
      return;
    }
    // `version` names the search, not the clock: its lock is absolute, whatever the clock did.
    const question = {
      ...step.question,
      check: "locate" as const,
      round: 0,
      version: this.searches,
    };
    if (this.slot.canAsk(this.frameEndMs)) this.slot.ask(question);
  }

  /** The search locked: the clock jumps there (if it is not already within the dead-band). */
  private locked(lock: RelocatorLock): void {
    const clock = this.clock;
    this.endSearch("locked");
    if (!clock || clock.paused) return;
    const heard = this.frameEndMs;
    const mediaTimeMs = clock.mediaAt(heard);
    const offsetMs = lock.mediaMs + (heard - lock.heardMs) * clock.rate - mediaTimeMs;
    if (Math.abs(offsetMs) <= this.o.deadBandMs) {
      // The clock was right: the mismatches were chance peaks.
      this.suspect = undefined;
      this.mismatchesInRow = 0;
      return;
    }
    this.jump(clock, offsetMs, mediaTimeMs, "locate");
  }

  private endSearch(outcome: SearchOutcome): void {
    if (!this.search) return;
    this.search = undefined;
    this.emit({
      kind: "searched",
      outcome,
      mediaTimeMs: this.clock?.mediaAt(this.frameEndMs) ?? 0,
    });
  }
}

/** A narrow confirm, a jump, a rate change or a pause: the search's question is settled or void. */
export function cancelsSearch(event: FollowEventBody): boolean {
  switch (event.kind) {
    case "checked":
      return event.verification.kind === "confirmed" && !event.wide;
    case "corrected":
    case "rate":
    case "paused":
      return true;
    case "relocated":
      return event.via !== "locate";
    default:
      return false;
  }
}
