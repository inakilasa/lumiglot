import { describe, expect, it } from "vitest";
import type { AdapterSession } from "../services/adapter";
import { withOwnSubtitles } from "./own-session";
import { OwnTrack } from "./own-track";

const record = () => ({
  name: "film.srt",
  pageKey: "https://example.org/watch",
  cues: [
    { id: "1", startMs: 10_000, endMs: 11_000, text: "the first line and the rest" },
    { id: "2", startMs: 20_000, endMs: 21_000, text: "Second" },
    { id: "3", startMs: 600_000, endMs: 601_000, text: "Far" },
  ],
  map: { scale: 1, offsetMs: 0 },
});

describe("OwnTrack", () => {
  it("moves by hand and by 'this line is being said now'", () => {
    const own = new OwnTrack();
    let changes = 0;
    own.onChange(() => changes++);
    own.set(record());
    own.nudge(500);
    expect(own.cues()[0]?.startMs).toBe(10_500);
    expect(own.lineNow("2", 25_250)).toBe(true);
    expect(own.map.offsetMs).toBe(5_250);
    expect(own.lineNow("nope", 1)).toBe(false);
    own.nudge(1e12); // clamped, never invalid
    expect(own.map.offsetMs).toBe(3_600_000);
    expect(changes).toBe(4);
  });

  it("gives the next line and its neighbours", () => {
    const own = new OwnTrack();
    own.set(record());
    const { lines, next } = own.linesAround(15_000);
    expect(lines[next]?.text).toBe("Second");
  });

  it("measures the frame-rate ratio from two locks far apart", () => {
    const own = new OwnTrack();
    own.set(record());
    const pal = 25 / 23.976;
    const video = (fileMs: number) => Math.round(fileMs * pal + 700);
    own.applyLock({ scale: 1, offsetMs: video(60_000) - 60_000 }, video(60_000));
    const v2 = video(1_200_000);
    const map = own.applyLock({ scale: 1, offsetMs: v2 - 1_200_000 }, v2);
    expect(map.scale).toBeCloseTo(pal, 6);
  });
});

describe("withOwnSubtitles", () => {
  it("shows the file over the adapter's cues and hides its notice", () => {
    const adapterCues = [{ id: "a", startMs: 0, endMs: 1, text: "adapter" }];
    const session = {
      id: "generic",
      cues: () => adapterCues,
      notice: () => "noSubtitles",
      onChange: () => () => undefined,
    } as unknown as AdapterSession;
    const own = new OwnTrack();
    const wrapped = withOwnSubtitles(session, own);
    expect(wrapped.cues()).toBe(adapterCues);
    expect(wrapped.notice?.()).toBe("noSubtitles");
    own.set(record());
    expect(wrapped.cues()[0]?.text).toContain("first line");
    expect(wrapped.notice?.()).toBeNull();
    expect(wrapped.language()).toBe("en");
  });
});
