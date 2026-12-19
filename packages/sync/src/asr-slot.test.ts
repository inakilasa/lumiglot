import { describe, expect, it } from "vitest";
import { ASR_STALE_MS, AsrSlot, MAX_ASR_ERRORS } from "./asr-slot";

const q = (heardMs: number) => ({ heardMs });

describe("AsrSlot", () => {
  it("asks one question at a time and hands it out once", () => {
    const slot = new AsrSlot(true);
    const first = q(10_000);
    expect(slot.canAsk(10_000)).toBe(true);
    expect(slot.ask(first)).toBe(true);
    expect(slot.take()).toBe(first);
    expect(slot.take()).toBeUndefined();
    expect(slot.canAsk(10_000 + ASR_STALE_MS)).toBe(false);
    expect(slot.settle(first, true)).toBe(true);
    expect(slot.canAsk(10_000)).toBe(true);
    expect(slot.calls).toBe(1);
  });

  it("abandons a stale question (an error) and ignores its late answer", () => {
    const slot = new AsrSlot(true);
    const stale = q(0);
    slot.ask(stale);
    expect(slot.canAsk(ASR_STALE_MS + 1)).toBe(true);
    const next = q(ASR_STALE_MS + 1);
    expect(slot.ask(next)).toBe(true);
    expect(slot.errors).toBe(1);
    expect(slot.settle(stale, true)).toBe(false);
    expect(slot.settle(next, true)).toBe(true);
  });

  it(`stops asking after ${MAX_ASR_ERRORS} errors in a row; a success resets the run`, () => {
    const slot = new AsrSlot(true);
    for (let k = 0; k < MAX_ASR_ERRORS - 1; k++) {
      const question = q(k);
      slot.ask(question);
      slot.settle(question, false);
    }
    const ok = q(9);
    slot.ask(ok);
    slot.settle(ok, true);
    expect(slot.canAsk(10)).toBe(true);
    for (let k = 0; k < MAX_ASR_ERRORS; k++) {
      const question = q(k);
      slot.ask(question);
      slot.settle(question, false);
    }
    expect(slot.canAsk(10)).toBe(false);
    expect(slot.errors).toBe(2 * MAX_ASR_ERRORS - 1);
  });

  it("never asks when disabled", () => {
    expect(new AsrSlot(false).canAsk(0)).toBe(false);
  });
});
