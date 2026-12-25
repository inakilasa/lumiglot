import type { AnchorMessage } from "@lumiglot/link";
import { describe, expect, it } from "vitest";
import { computeSnapshot, type SnapshotInput } from "./link-snapshot";

const anchor: AnchorMessage = {
  t: "anchor",
  term: 1,
  rev: 1,
  positionMs: 1_000,
  rate: 1,
  playing: true,
  at: 0,
  jump: false,
  caps: { play: true, pause: true, seek: true },
  track: { id: "x1", title: "Film", lang: "en" },
};

const facts = (source: "self" | "peer" | "lost" | "none") => ({
  phase: "linked",
  role: "follower" as const,
  source,
  screen: true,
  held: false,
  offsetMs: 0,
  uncertaintyMs: 10,
  lastCorrection: null,
  unansweredMs: 0,
});

const input = (over: Partial<SnapshotInput>): SnapshotInput => ({
  phase: "linked",
  transportUp: true,
  epoch: 1,
  facts: facts("peer"),
  film: anchor.track,
  sourceAnchor: anchor,
  sourceRoles: ["source", "screen"],
  sawSource: true,
  problem: null,
  label: "iPhone",
  known: [],
  live: new Set(),
  ...over,
});

describe("computeSnapshot remote view (M8-T5a)", () => {
  it("a browser tab as source: its buttons, and words are saved here", () => {
    expect(computeSnapshot(input({})).remote).toEqual({
      caps: { play: true, pause: true, seek: true },
      playing: true,
      saveHere: true,
    });
  });

  it("says the source is a tab also after it went quiet", () => {
    const lost = computeSnapshot(input({ facts: facts("lost") }));
    expect(lost.sourceTab).toBe(true);
    expect(computeSnapshot(input({ sourceRoles: ["source", "remote"] })).sourceTab).toBe(false);
  });

  it("a phone that listens to a TV is the remote itself: a screen next to it only looks up", () => {
    const remote = computeSnapshot(input({ sourceRoles: ["source", "remote"] })).remote;
    expect(remote?.saveHere).toBe(false);
  });

  it("nothing when this device is the source, the source went quiet, or no anchor came yet", () => {
    expect(computeSnapshot(input({ facts: facts("self") })).remote).toBeNull();
    expect(computeSnapshot(input({ facts: facts("lost") })).remote).toBeNull();
    expect(computeSnapshot(input({ sourceAnchor: null })).remote).toBeNull();
  });
});

describe("computeSnapshot quiet (M7c-T8)", () => {
  it("a device that has not answered for 15 s makes the link quiet, not working", () => {
    const after = (unansweredMs: number) =>
      computeSnapshot(input({ facts: { ...facts("peer"), unansweredMs } })).quiet;
    expect([after(0), after(14_999), after(15_000)]).toEqual([false, false, true]);
  });
});
