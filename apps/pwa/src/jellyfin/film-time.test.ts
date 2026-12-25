import { describe, expect, it } from "vitest";
import {
  bestOffset,
  filmTimeAt,
  needsCorrection,
  nextPollDelay,
  SessionFollower,
} from "./film-time";
import type { PlayingSession } from "./sessions";

function timeOf(follower: SessionFollower, now: number): number {
  if (!follower.anchor) throw new Error("no anchor");
  return filmTimeAt(follower.anchor, now);
}

const session = (over: Partial<PlayingSession> = {}): PlayingSession => ({
  id: "s1",
  device: "TV",
  client: "Jellyfin Web",
  item: { id: "i1", kind: "movie", name: "Film" },
  positionMs: 60_000,
  paused: false,
  canSeek: true,
  controllable: true,
  checkInMs: 1_000_000,
  ...over,
});

describe("bestOffset", () => {
  it("keeps the sample with the shortest round trip", () => {
    const offset = bestOffset([
      { sentAt: 0, receivedAt: 400, serverIn: 5200, serverOut: 5200 },
      { sentAt: 1000, receivedAt: 1100, serverIn: 6050, serverOut: 6050 },
    ]);
    expect(offset).toEqual({ offsetMs: 5000, errorMs: 50 });
    expect(bestOffset([{ sentAt: 10, receivedAt: 5, serverIn: 0, serverOut: 0 }])).toBeNull();
  });
});

describe("SessionFollower", () => {
  const offset = { offsetMs: 500_000, errorMs: 20 };

  it("anchors at the client's report time converted to the local clock", () => {
    const follower = new SessionFollower("s1");
    expect(follower.observe([session()], 501_000, offset)).toBe("first");
    // Reported at server 1,000,000 = local 500,000; one second later the film is one second on.
    expect(follower.anchor?.atMs).toBe(500_000);
    expect(timeOf(follower, 501_000)).toBe(61_000);
  });

  it("ignores identical replies, sees seeks, pauses and the next item", () => {
    const follower = new SessionFollower("s1");
    follower.observe([session()], 501_000, offset);
    expect(follower.observe([session()], 503_000, offset)).toBe("same");
    expect(
      follower.observe([session({ positionMs: 600_000, checkInMs: 1_004_000 })], 505_000, offset),
    ).toBe("changed");
    expect(timeOf(follower, 505_000)).toBe(601_000);
    follower.observe(
      [session({ positionMs: 610_000, paused: true, checkInMs: 1_014_000 })],
      515_000,
      offset,
    );
    expect(timeOf(follower, 530_000)).toBe(610_000);
    const next = { id: "i2", kind: "episode" as const, name: "Next" };
    expect(
      follower.observe(
        [session({ item: next, positionMs: 0, checkInMs: 1_020_000 })],
        521_000,
        offset,
      ),
    ).toBe("item");
  });

  it("uses the reply's arrival when the report time did not move, and never the future", () => {
    const follower = new SessionFollower("s1");
    follower.observe([session()], 501_000, offset);
    follower.observe([session({ positionMs: 70_000 })], 510_000, offset);
    expect(follower.anchor?.atMs).toBe(510_000);
    const skewed = new SessionFollower("s1");
    skewed.observe([session({ checkInMs: 2_000_000 })], 501_000, offset);
    expect(skewed.anchor?.atMs).toBe(501_000);
  });

  it("says gone after two polls without the session", () => {
    const follower = new SessionFollower("s1");
    follower.observe([session()], 501_000, null);
    expect(follower.observe([], 503_000, null)).toBe("missing");
    expect(follower.observe([session({ id: "other" })], 505_000, null)).toBe("gone");
  });
});

describe("pace and corrections", () => {
  it("polls fast only while playing and visible, slower when slow or failing", () => {
    expect(nextPollDelay({ playing: true, visible: true, failures: 0, lastLatencyMs: 100 })).toBe(
      2000,
    );
    expect(nextPollDelay({ playing: false, visible: true, failures: 0, lastLatencyMs: 100 })).toBe(
      5000,
    );
    expect(nextPollDelay({ playing: true, visible: false, failures: 0, lastLatencyMs: 100 })).toBe(
      15_000,
    );
    expect(nextPollDelay({ playing: true, visible: true, failures: 0, lastLatencyMs: 1500 })).toBe(
      4500,
    );
    expect(nextPollDelay({ playing: true, visible: true, failures: 1, lastLatencyMs: 0 })).toBe(
      4000,
    );
    expect(nextPollDelay({ playing: true, visible: true, failures: 9, lastLatencyMs: 0 })).toBe(
      60_000,
    );
  });

  it("corrects only beyond 300 ms or on a play/pause change", () => {
    expect(needsCorrection(10_000, 10_250, true, true)).toBe(false);
    expect(needsCorrection(10_000, 10_400, true, true)).toBe(true);
    expect(needsCorrection(10_000, 10_000, true, false)).toBe(true);
  });
});
