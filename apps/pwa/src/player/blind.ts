import type { Cue } from "@lumiglot/core";
import { lastStarted } from "./recent-lines";

/**
 * Blind listening (M9-T2): which line is revealed, when it hides again, and the honest count
 * of the film session. Pure; the player keeps the state in memory only (statistics are M9-T3).
 *
 * Rules, kept simple:
 * - Asking shows the line that is on now, or the last one spoken in a gap. Nothing earlier or later.
 * - It hides when the learner hides it, `AFTER_NEXT_MS` after the next line starts, or when the
 *   film is taken back before it (a seek; a small nudge of the clock is tolerated).
 * - A line counts as "passed" once the clock was on it while the mode was on; as "asked" once
 *   it was shown on purpose. Both are sets: seeking back and asking again never counts twice.
 * - While the subtitles are held (searching again) nothing changes.
 */
export const AFTER_NEXT_MS = 3_000;
export const NUDGE_SLACK_MS = 2_000;

export interface BlindState {
  /** Index of the line shown now, or null. */
  revealed: number | null;
  passed: ReadonlySet<number>;
  asked: ReadonlySet<number>;
}

export const INITIAL_BLIND: BlindState = { revealed: null, passed: new Set(), asked: new Set() };

const plus = (set: ReadonlySet<number>, index: number): ReadonlySet<number> =>
  set.has(index) ? set : new Set(set).add(index);

function expired(cues: readonly Cue[], index: number, timeMs: number): boolean {
  const cue = cues[index];
  if (!cue) return true;
  if (timeMs < cue.startMs - NUDGE_SLACK_MS) return true;
  const next = cues[index + 1];
  return timeMs >= (next ? next.startMs : cue.endMs) + AFTER_NEXT_MS;
}

/** Call on every clock tick while the mode is on. Returns the same object when nothing changed. */
export function observe(
  state: BlindState,
  cues: readonly Cue[],
  timeMs: number,
  held: boolean,
): BlindState {
  if (held) return state;
  const current = lastStarted(cues, timeMs);
  const passed = current >= 0 ? plus(state.passed, current) : state.passed;
  const revealed =
    state.revealed !== null && expired(cues, state.revealed, timeMs) ? null : state.revealed;
  if (passed === state.passed && revealed === state.revealed) return state;
  return { ...state, passed, revealed };
}

/** The learner asks to see the line (nothing to show before the first line starts). */
export function reveal(state: BlindState, cues: readonly Cue[], timeMs: number): BlindState {
  const index = lastStarted(cues, timeMs);
  if (index < 0 || expired(cues, index, timeMs)) return state;
  return { revealed: index, passed: plus(state.passed, index), asked: plus(state.asked, index) };
}

export const hide = (state: BlindState): BlindState =>
  state.revealed === null ? state : { ...state, revealed: null };

/** Lines the learner opened on purpose another way (the list of last lines). */
export function markAsked(state: BlindState, indices: readonly number[]): BlindState {
  const fresh = indices.filter((index) => !state.asked.has(index));
  if (fresh.length === 0) return state;
  return {
    ...state,
    passed: new Set([...state.passed, ...fresh]),
    asked: new Set([...state.asked, ...fresh]),
  };
}

export const blindCounts = (state: BlindState) => ({
  passed: state.passed.size,
  asked: state.asked.size,
});

/** Whether there is a line to ask for at this time. */
export const canReveal = (cues: readonly Cue[], timeMs: number): boolean =>
  lastStarted(cues, timeMs) >= 0;
