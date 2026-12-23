import { describe, expect, it } from "vitest";
import { cpuSlice, timeCpu } from "./cpu-timing";

const clockWith = (slices: number[]) => {
  let now = 0;
  let index = 0;
  let yields = 0;
  return {
    get yields() {
      return yields;
    },
    deps: {
      now: () => now,
      yieldToPage: async () => {
        yields += 1;
      },
      slice: () => {
        now += slices[index] ?? 1;
        index += 1;
      },
    },
  };
};

describe("timeCpu: a short CPU timing", () => {
  it("returns the fastest slice (JIT warm-up and interruptions only make slices slower)", async () => {
    const clock = clockWith([6, 5.5, 2.1, 2, 9, 2.05]);
    expect(await timeCpu(clock.deps, { maxSlices: 6, budgetMs: 1000 })).toBe(2);
  });

  it("yields to the page before every slice and stops at its time budget", async () => {
    const clock = clockWith(Array(50).fill(40));
    await timeCpu(clock.deps, { maxSlices: 24, budgetMs: 150 });
    expect(clock.yields).toBe(4); // 4 × 40 ms ≥ 150 ms
  });

  it("the slice does real float work and is deterministic", () => {
    const a = new Float32Array(2048).fill(1);
    const b = new Float32Array(2048).fill(0.5);
    expect(cpuSlice(a, b)).toBe(cpuSlice(a, b));
    expect(cpuSlice(a, b)).toBeGreaterThan(0);
  });
});
