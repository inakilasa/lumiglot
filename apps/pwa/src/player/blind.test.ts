import type { Cue } from "@lumiglot/core";
import { describe, expect, it } from "vitest";
import {
  AFTER_NEXT_MS,
  blindCounts,
  canReveal,
  hide,
  INITIAL_BLIND,
  markAsked,
  observe,
  reveal,
} from "./blind";

const cue = (id: string, startMs: number, endMs: number): Cue => ({ id, startMs, endMs, text: id });
const cues = [cue("a", 1000, 2000), cue("b", 5000, 6000), cue("c", 9000, 10000)];

describe("blind listening state", () => {
  it("shows nothing before the first line and can not be asked", () => {
    expect(canReveal(cues, 500)).toBe(false);
    expect(reveal(INITIAL_BLIND, cues, 500)).toBe(INITIAL_BLIND);
  });

  it("reveals the line on now, or the last one spoken in a gap, never a later one", () => {
    expect(reveal(INITIAL_BLIND, cues, 1500).revealed).toBe(0);
    expect(reveal(INITIAL_BLIND, cues, 3000).revealed).toBe(0);
    expect(reveal(INITIAL_BLIND, cues, 5100).revealed).toBe(1);
  });

  it("stays until a while after the next line starts, then hides", () => {
    const shown = reveal(INITIAL_BLIND, cues, 1500);
    expect(observe(shown, cues, 4000, false).revealed).toBe(0);
    expect(observe(shown, cues, 5000 + AFTER_NEXT_MS - 1, false).revealed).toBe(0);
    expect(observe(shown, cues, 5000 + AFTER_NEXT_MS, false).revealed).toBeNull();
  });

  it("the last line hides after its end plus the same wait", () => {
    const shown = reveal(INITIAL_BLIND, cues, 9500);
    expect(observe(shown, cues, 10000 + AFTER_NEXT_MS - 1, false).revealed).toBe(2);
    expect(observe(shown, cues, 10000 + AFTER_NEXT_MS, false).revealed).toBeNull();
  });

  it("hides when the film is taken back, but a small nudge keeps it", () => {
    const shown = reveal(INITIAL_BLIND, cues, 5500);
    expect(observe(shown, cues, 4500, false).revealed).toBe(1);
    expect(observe(shown, cues, 100, false).revealed).toBeNull();
  });

  it("does not reveal (or count) a line that would hide at once", () => {
    expect(reveal(INITIAL_BLIND, cues, 10000 + AFTER_NEXT_MS)).toBe(INITIAL_BLIND);
  });

  it("holds everything while the subtitles are held", () => {
    const shown = reveal(INITIAL_BLIND, cues, 1500);
    expect(observe(shown, cues, 60000, true)).toBe(shown);
  });

  it("counts lines once: seeking back and asking again never doubles", () => {
    let state = observe(INITIAL_BLIND, cues, 1500, false);
    state = reveal(state, cues, 1500);
    state = observe(state, cues, 5500, false);
    state = observe(state, cues, 1500, false);
    state = reveal(state, cues, 1500);
    expect(blindCounts(state)).toEqual({ passed: 2, asked: 1 });
  });

  it("returns the same object when nothing changes, and hide is idempotent", () => {
    const state = observe(INITIAL_BLIND, cues, 1500, false);
    expect(observe(state, cues, 1600, false)).toBe(state);
    expect(hide(state)).toBe(state);
    expect(hide(reveal(state, cues, 1500)).revealed).toBeNull();
  });

  it("lines opened another way count as asked and passed", () => {
    const state = markAsked(INITIAL_BLIND, [0, 1]);
    expect(blindCounts(state)).toEqual({ passed: 2, asked: 2 });
    expect(markAsked(state, [1])).toBe(state);
  });
});
