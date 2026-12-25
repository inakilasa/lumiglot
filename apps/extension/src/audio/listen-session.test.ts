import { describe, expect, it } from "vitest";
import { OwnTrack } from "../own/own-track";
import { type ListenEnd, ListenSession, type ListenStatus } from "./listen-session";
import type { VideoState } from "./video-clock";

// Invented timing: lines of 1–3 s with 0.4–4 s gaps, deterministic.
function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function fileCues() {
  const cues = [];
  const next = rng(42);
  let t = 0;
  for (let i = 0; i < 1_500; i++) {
    t += Math.round(400 + next() * 3_600);
    const length = Math.round(1_000 + next() * 2_000);
    cues.push({ id: String(i + 1), startMs: t, endMs: t + length, text: `Line ${i}` });
    t += length;
  }
  return cues;
}

function harness(
  trueOffsetMs: number,
  opts: { silent?: boolean; pauseAtMs?: number; quietUntilVideoMs?: number } = {},
) {
  const cues = fileCues();
  const own = new OwnTrack();
  own.set({ name: "f.srt", pageKey: "k", cues, map: { scale: 1, offsetMs: 0 } });
  let wall = 1_000_000;
  let video: VideoState = {
    currentTime: 600,
    paused: false,
    seeking: false,
    ended: false,
    playbackRate: 1,
  };
  const stops: ListenEnd[] = [];
  const statuses: ListenStatus[] = [];
  const session = new ListenSession({
    own,
    video: () => video,
    isProtected: () => false,
    now: () => wall,
    stop: (r) => stops.push(r),
    changed: (s) => statuses.push(s),
    saveMap: () => undefined,
  });
  const speaking = (videoMs: number) =>
    !opts.silent &&
    videoMs >= (opts.quietUntilVideoMs ?? 0) &&
    cues.some((c) => videoMs >= c.startMs + trueOffsetMs && videoMs < c.endMs + trueOffsetMs);
  const runFor = (ms: number) => {
    for (let elapsed = 0; elapsed < ms; elapsed += 500) {
      const values: number[] = [];
      for (let f = 0; f < 25; f++)
        values.push(video.paused ? 0 : speaking(video.currentTime * 1000 + f * 20) ? 1 : 0.05);
      wall += 500;
      if (!video.paused) video = { ...video, currentTime: video.currentTime + 0.5 };
      if (opts.pauseAtMs !== undefined && elapsed === opts.pauseAtMs)
        video = { ...video, paused: true };
      session.tick();
      session.frames(wall, values);
    }
  };
  return { session, own, runFor, stops, statuses };
}

describe("ListenSession", () => {
  it("keeps checking after the first minute (only music before)", () => {
    const h = harness(3_700, { quietUntilVideoMs: 675_000 });
    h.runFor(140_000);
    expect(h.stops).toEqual(["locked"]);
    expect(Math.abs(h.own.map.offsetMs - 3_700)).toBeLessThanOrEqual(100);
    expect(h.statuses.at(-1)?.heardMs).toBeGreaterThan(60_000);
  });

  it("finds the file's offset on the video clock and stops by itself", () => {
    const h = harness(3_700);
    h.runFor(60_000);
    expect(h.stops).toEqual(["locked"]);
    expect(h.session.current.phase).toBe("found");
    expect(Math.abs(h.own.map.offsetMs - 3_700)).toBeLessThanOrEqual(100);
  });

  it("silence: not found at the time limit, the old offset stays", () => {
    const h = harness(3_700, { silent: true });
    h.own.nudge(500);
    h.runFor(160_000);
    expect(h.stops).toEqual(["notFound"]);
    expect(h.own.map.offsetMs).toBe(500);
  });

  it("a long pause stops the capture", () => {
    const h = harness(3_700, { pauseAtMs: 5_000 });
    h.runFor(70_000);
    expect(h.stops).toEqual(["paused"]);
    expect(h.statuses.some((s) => s.waiting === "paused")).toBe(true);
  });
});
