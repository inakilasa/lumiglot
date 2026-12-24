import { describe, expect, it } from "vitest";
import { createRunner, deferred } from "./runner";

describe("runner", () => {
  it("makes a run stale as soon as a newer one starts", () => {
    const runner = createRunner();
    const first = runner.start();
    expect(first.isCurrent()).toBe(true);
    const second = runner.start();
    expect(first.isCurrent()).toBe(false);
    expect(first.signal.aborted).toBe(true);
    expect(second.isCurrent()).toBe(true);
  });

  it("cancel ends the current run", () => {
    const runner = createRunner();
    const run = runner.start();
    runner.cancel();
    expect(run.isCurrent()).toBe(false);
  });

  it("resolves a deferred once", async () => {
    const d = deferred<number>();
    d.resolve(1);
    d.resolve(2);
    expect(await d.promise).toBe(1);
  });
});
