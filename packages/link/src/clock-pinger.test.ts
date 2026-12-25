import { describe, expect, it } from "vitest";
import { ClockPinger } from "./clock-pinger.js";

/** Drives a pinger once a second like `LinkDevice.tick`, answering or not. */
function run(pinger: ClockPinger, from: number, to: number, answer: boolean) {
  const stalls: number[] = [];
  let pings = 0;
  let n = 0;
  for (let now = from; now <= to; now += 1_000) {
    if (pinger.stalled(now, ["src"]).length > 0) stalls.push(now);
    for (const ping of pinger.due(now, ["src"], () => `id${now}-${n++}`)) {
      pings++;
      const pong = { ...ping, t: "pong", to: "me", t1: now + 5, t2: now + 5 } as const;
      if (answer) pinger.pong(pong, "src", "me", now + 10);
    }
  }
  return { stalls, pings };
}

describe("clock pinger: no answer (M7c-T8)", () => {
  it("answered pings never stall: only the burst and the 2-minute ping", () => {
    const pinger = new ClockPinger();
    pinger.burst(0);
    expect(run(pinger, 0, 600_000, true)).toEqual({ stalls: [], pings: 4 + 4 });
  });

  it("unanswered pings retry 3 s after the burst, backing off to one a minute", () => {
    const pinger = new ClockPinger();
    pinger.burst(0);
    const { stalls } = run(pinger, 0, 300_000, false);
    const gaps = stalls.slice(1).map((t, i) => t - (stalls[i] ?? 0));
    expect(stalls[0]).toBe(3_000);
    expect(gaps.slice(0, 5)).toEqual([3_000, 6_000, 12_000, 24_000, 48_000]);
    expect(Math.max(...gaps)).toBe(60_000);
    expect(stalls.length).toBeLessThanOrEqual(10);
  });

  it("one answer ends it; later lost pings cost nothing until the target rejoins", () => {
    const pinger = new ClockPinger();
    pinger.burst(0);
    expect(run(pinger, 0, 20_000, false).stalls).toEqual([3_000, 6_000, 12_000]);
    // The retry at 24 s is answered by its first ping: its other pings are not sent.
    expect(run(pinger, 21_000, 140_000, true)).toEqual({ stalls: [24_000], pings: 2 });
    // The 2-minute ping at 243 s is lost: no retry.
    expect(run(pinger, 141_000, 250_000, false)).toEqual({ stalls: [], pings: 1 });
    pinger.rejoined("src");
    pinger.burst(170_000);
    expect(run(pinger, 170_000, 180_000, false).stalls).toEqual([173_000, 176_000]);
  });

  it("a target no longer pinged, or rejoining, starts afresh (no stale age, no long backoff)", () => {
    const pinger = new ClockPinger();
    pinger.burst(0);
    expect(run(pinger, 0, 60_000, false).stalls.length).toBeGreaterThan(3);
    pinger.due(61_000, ["other"], () => "x"); // the source changed: "src" is no longer pinged
    expect(pinger.unansweredFor(61_000, ["src"])).toBe(0);
    pinger.rejoined("src");
    pinger.burst(62_000);
    expect(run(pinger, 62_000, 68_000, false).stalls).toEqual([65_000, 68_000]);
  });

  it("per target: a mute peer backs off and stops, an answering one costs nothing extra", () => {
    for (const targets of [
      ["a", "mute"],
      ["a", "b", "mute"],
    ]) {
      const pinger = new ClockPinger();
      pinger.burst(0);
      const stalls: string[][] = [];
      const pingsTo = new Map<string, number>();
      let n = 0;
      for (let now = 0; now <= 600_000; now += 1_000) {
        const stalled = pinger.stalled(now, targets);
        if (stalled.length > 0) stalls.push(stalled);
        for (const ping of pinger.due(now, targets, () => `id${n++}`)) {
          pingsTo.set(ping.to, (pingsTo.get(ping.to) ?? 0) + 1);
          const pong = { ...ping, t: "pong", to: "me", t1: now, t2: now } as const;
          if (ping.to !== "mute") pinger.pong(pong, ping.to, "me", now + 10);
        }
      }
      // Only the mute peer is retried, 8 times at most; answering peers get the regular pings.
      expect(stalls).toEqual(Array.from({ length: 8 }, () => ["mute"]));
      expect(pingsTo.get("a")).toBe(4 + 4);
      expect(pingsTo.get("mute")).toBeLessThanOrEqual(4 + 4 + 8 * 4);
      // Whole cost over 10 min (hellos + pings + pongs): far below 2 frames/s.
      const frames = stalls.length + [...pingsTo.values()].reduce((x, y) => x + y, 0) * 2;
      expect(frames / 600).toBeLessThan(0.3);
    }
  });
});
