import { describe, expect, it } from "vitest";
import { Relocator, type RelocatorSetup, type RelocatorStep } from "./relocator";
import {
  CLIP_RATE,
  CLIPS,
  type ClipSpec,
  FOLLOW_TRANSCRIBERS,
  film,
  renderTimeline,
} from "./testing";

// M5-T4f: the narrowed `locate` the follow loop runs on `lost`, fed chunk by chunk.

const quiet = CLIPS[0] as ClipSpec;
const AT = 516_377; // film time when the search starts
const START_HEARD = 100_000; // audio the follow loop had heard by then
const CHUNK = 4_000;
const pcm = renderTimeline(quiet, [{ play: AT, ms: 90_000 }]);
/** Film time at heard `heardMs` (follow loop timeline): the truth. */
const truth = (heardMs: number) => AT + heardMs - START_HEARD;

function relocator(overrides: Partial<RelocatorSetup>): Relocator {
  return new Relocator({
    sampleRate: CLIP_RATE,
    cues: film.cues,
    startHeardMs: START_HEARD,
    centerMs: AT + 180_000, // the clock is 3 min off
    rate: 1,
    rangeMs: 300_000,
    budgetMs: 80_000,
    asrWindowMs: 8_000,
    ...overrides,
  });
}

/** Feeds chunks until a step (answering questions with `words`); undefined at the end of audio. */
function run(search: Relocator, words?: (from: number, to: number) => string) {
  const steps: RelocatorStep[] = [];
  for (let at = 0; at < pcm.length; at += CHUNK) {
    search.push(pcm.subarray(at, at + CHUNK));
    const step = search.check();
    if (!step) continue;
    steps.push(step);
    if (step.kind !== "ask") return { step, steps };
    const { heardMs, windowMs } = step.question;
    const answer = search.answer(
      step.question,
      words?.(truth(heardMs - windowMs), truth(heardMs)) ?? "",
    );
    if (answer.lock) return { step: answer.lock, steps };
  }
  return { step: undefined, steps };
}

describe("Relocator", () => {
  it("locks on the envelope inside the range (heard times on the follow loop's timeline)", () => {
    const { step } = run(relocator({}));
    expect(step).toMatchObject({ kind: "lock", via: "envelope" });
    if (step?.kind !== "lock") return;
    expect(step.heardMs).toBeGreaterThanOrEqual(START_HEARD + 30_000); // `firstLockMs`
    expect(Math.abs(step.mediaMs - truth(step.heardMs))).toBeLessThan(500);
  });

  it("never locks outside the range, even where the whole film agrees: the budget runs out", () => {
    const { step, steps } = run(relocator({ centerMs: AT + 480_000, budgetMs: 60_000 }));
    expect(steps.some((s) => s.kind === "lock")).toBe(false);
    expect(step).toEqual({ kind: "expired" });
  });

  it("asks ASR when the envelope is ambiguous, and locks on the words of the film", () => {
    const search = relocator({ policy: { minMargin: 2 } }); // the envelope never decides alone
    const { step, steps } = run(search, FOLLOW_TRANSCRIBERS.perfect);
    expect(steps[0]?.kind).toBe("ask");
    expect(step).toMatchObject({ kind: "lock", via: "asr" });
    if (step?.kind !== "lock") return;
    expect(Math.abs(step.mediaMs - truth(step.heardMs))).toBeLessThan(500);
  });

  it("words of another scene never lock", () => {
    const search = relocator({ policy: { minMargin: 2 } });
    const { steps } = run(search, FOLLOW_TRANSCRIBERS["other scene"]);
    expect(steps.some((s) => s.kind === "ask")).toBe(true);
    expect(steps.some((s) => s.kind === "lock")).toBe(false);
  });

  it("does not ask ASR when no candidate is in the range", () => {
    const search = relocator({ policy: { minMargin: 2 }, centerMs: AT + 1_800_000 });
    const { steps } = run(search, FOLLOW_TRANSCRIBERS.perfect);
    expect(steps.some((s) => s.kind === "ask")).toBe(false);
  });
});
