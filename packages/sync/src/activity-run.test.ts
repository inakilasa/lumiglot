import { describe, expect, it } from "vitest";
import { ActivityRun } from "./activity-run";

const feed = (run: ActivityRun, fromMs: number, count: number, value = 1) => {
  for (let i = 0; i < count; i++) run.push(fromMs + i * 20, value);
};

describe("ActivityRun", () => {
  it("lays frames on the video clock and resumes after a pause", () => {
    const run = new ActivityRun();
    feed(run, 10_000, 50);
    run.push(null, 1); // paused: dropped
    feed(run, 11_000, 50, 0); // the video time did not move during the pause
    expect(run.startMs).toBe(10_000);
    expect(run.heardMs).toBe(2_000);
  });

  it("starts again after a seek and ignores jitter", () => {
    const run = new ActivityRun();
    feed(run, 5_000, 10);
    run.push(5_195, 1); // 5 ms early: same slot as the expected 5 200
    run.push(5_205, 1); // already counted
    expect(run.heardMs).toBe(220);
    run.push(5_260, 0.5); // one frame lost: held
    expect(run.heardMs).toBe(280);
    feed(run, 90_000, 3);
    expect(run.startMs).toBe(90_000);
    expect(run.heardMs).toBe(60);
  });

  it("keeps only the newest frames and clamps values", () => {
    const run = new ActivityRun(20, 1_000);
    feed(run, 0, 80, 7);
    expect(run.heardMs).toBe(1_000);
    expect(run.totalMs).toBe(1_600);
    expect(run.startMs).toBe(600);
    expect(Math.max(...run.activity())).toBe(1);
    run.push(Number.NaN, 1);
    expect(run.heardMs).toBe(1_000);
  });
});
