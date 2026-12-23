import { describe, expect, it } from "vitest";
import { MIN_WINDOWS, SpeedCheck, SpeedJudge } from "./speed-check";

describe("SpeedCheck: the estimate against real windows", () => {
  it("no verdict before enough windows", () => {
    const check = new SpeedCheck();
    for (let i = 1; i < MIN_WINDOWS; i += 1) check.add(5000, 3000);
    expect(check.verdict()).toBeUndefined();
  });

  it("a single slow window (or two) does not make it too slow", () => {
    const check = new SpeedCheck();
    for (let i = 0; i < MIN_WINDOWS; i += 1) check.add(i < 2 ? 20_000 : 300, 3000);
    expect(check.verdict()).toEqual({ median: 0.1, windows: MIN_WINDOWS, tooSlow: false });
  });

  it("a median above one second of work per second of audio is too slow", () => {
    const check = new SpeedCheck();
    for (let i = 0; i < 10; i += 1) check.add(i % 2 ? 4000 : 3500, 3000);
    expect(check.verdict()).toMatchObject({ tooSlow: true, windows: 10 });
    expect(check.verdict()?.median).toBeCloseTo(1.25, 2);
  });

  it("ignores windows without audio or with a broken time", () => {
    const check = new SpeedCheck();
    for (let i = 0; i < 20; i += 1) check.add(100, 0);
    check.add(Number.NaN, 1000);
    expect(check.verdict()).toBeUndefined();
  });
});

describe("SpeedJudge: one announcement per model and page", () => {
  it("judges a slow model once, keeps measuring, and again only after forget", () => {
    const judge = new SpeedJudge<string>();
    const run = (n: number) =>
      Array.from({ length: n }, () => judge.add("m", 4000, 3000)).filter((r) => r.newlySlow).length;
    expect(run(MIN_WINDOWS)).toBe(1);
    expect(run(30)).toBe(0); // the session goes on with it: no repeated alert
    expect(judge.add("other", 100, 3000).newlySlow).toBe(false);
    judge.forget("m");
    expect(run(MIN_WINDOWS)).toBe(1);
  });
});
