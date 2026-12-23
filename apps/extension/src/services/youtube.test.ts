// The session against a small fake of the YouTube page: SPA moves, ads, captions off, live, cleanup.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createYoutubeSession } from "./youtube";

interface World {
  path: string;
  search: string;
  classes: Set<string>;
  hasPlayer: boolean;
  lines: string[];
  rollup: boolean;
  button: "on" | "off" | "none";
  live: boolean;
  time: number;
  seeking: boolean;
  sheets: unknown[];
  listeners: Map<string, Set<() => void>>;
}

function fake() {
  const world: World = {
    path: "/",
    search: "",
    classes: new Set(),
    hasPlayer: true,
    lines: [],
    rollup: false,
    button: "on",
    live: false,
    time: 0,
    seeking: false,
    sheets: [],
    listeners: new Map(),
  };
  const videoListeners = new Map<string, Set<() => void>>();
  const video = {
    get currentTime() {
      return world.time;
    },
    set currentTime(v: number) {
      world.time = v;
    },
    get duration() {
      return world.live ? Number.POSITIVE_INFINITY : 600;
    },
    get seeking() {
      return world.seeking;
    },
    paused: true,
    ended: false,
    isConnected: true,
    pause: vi.fn(),
    play: vi.fn(async () => undefined),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 450 }),
    addEventListener: (n: string, f: () => void) => {
      const set = videoListeners.get(n) ?? new Set();
      set.add(f);
      videoListeners.set(n, set);
    },
    removeEventListener: (n: string, f: () => void) => videoListeners.get(n)?.delete(f),
  };
  const lineElements = () =>
    world.lines.map((text) => ({ textContent: text, classList: { contains: () => false } }));
  const captionWindow = () => ({
    classList: { contains: (c: string) => world.rollup && c === "ytp-caption-window-rollup" },
    querySelectorAll: (sel: string) => (sel === ".caption-visual-line" ? lineElements() : []),
  });
  const buttonEl = () => ({
    hidden: world.button === "none",
    ownerDocument: { defaultView: { getComputedStyle: () => ({ display: "block" }) } },
    getAttribute: () => String(world.button === "on"),
  });
  const player = {
    classList: { contains: (c: string) => world.classes.has(c) },
    querySelector(sel: string) {
      if (sel.startsWith("video")) return video;
      if (sel === ".ytp-subtitles-button") return buttonEl();
      if (sel === ".ytp-time-display.ytp-live") return world.live ? {} : null;
      return null;
    },
    querySelectorAll: (sel: string) => (sel.includes("caption-window") ? [captionWindow()] : []),
  };
  class Sheet {
    replaceSync() {}
  }
  const win = {
    location: {
      get pathname() {
        return world.path;
      },
      get search() {
        return world.search;
      },
    },
    performance: { now: () => Date.now() },
    setInterval: (f: () => void, ms: number) => setInterval(f, ms),
    clearInterval: (id: number) => clearInterval(id),
    CSSStyleSheet: Sheet,
    getComputedStyle: () => ({ display: "block" }),
  };
  const doc = {
    defaultView: win,
    title: "(2) Our film - YouTube",
    get adoptedStyleSheets() {
      return world.sheets;
    },
    set adoptedStyleSheets(v: unknown[]) {
      world.sheets = v;
    },
    querySelector: (sel: string) => (sel === "#movie_player" && world.hasPlayer ? player : null),
    addEventListener: (n: string, f: () => void) => {
      const set = world.listeners.get(n) ?? new Set();
      set.add(f);
      world.listeners.set(n, set);
    },
    removeEventListener: (n: string, f: () => void) => world.listeners.get(n)?.delete(f),
  };
  return { world, doc: doc as unknown as Document, videoListeners };
}

const watch = (w: World, id = "aaaaaaaaaaa") => {
  w.path = "/watch";
  w.search = `?v=${id}`;
};
const tick = (ms = 100) => vi.advanceTimersByTime(ms);

describe("youtube session", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000);
  });
  afterEach(() => vi.useRealTimers());

  function opened() {
    const f = fake();
    watch(f.world);
    const session = createYoutubeSession(f.doc);
    tick(2_000); // past the settling time after the first load
    return { ...f, session };
  }

  it("records the captions on screen as timed cues, hides YouTube's own text", () => {
    const { world, session } = opened();
    world.time = 5;
    world.lines = ["Hello from our own captions."];
    tick();
    world.time = 6;
    tick(300);
    expect(session.cues()).toMatchObject([
      { text: "Hello from our own captions.", startMs: 5_000 },
    ]);
    expect(session.timeMs()).toBe(6_000);
    expect(world.sheets).toHaveLength(1);
    expect(session.title()).toBe("Our film");
  });

  it("restores YouTube's own captions exactly when disposed", () => {
    const { world, session, videoListeners } = opened();
    expect(world.sheets).toHaveLength(1);
    session.dispose();
    expect(world.sheets).toHaveLength(0);
    expect([...(world.listeners.get("yt-navigate-start") ?? [])]).toHaveLength(0);
    expect([...(videoListeners.get("seeking") ?? [])]).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("a page that is not a watch page has no picture, no cues and no stuck overlay", () => {
    const { world, session } = opened();
    world.lines = ["a line"];
    tick();
    world.path = "/shorts/abcdefghijk";
    world.search = "";
    tick();
    expect(session.videoRect()).toBeNull();
    expect(session.cues()).toEqual([]);
    expect(session.timeMs()).toBeNull();
    expect(world.sheets).toHaveLength(0); // YouTube's own captions are back (miniplayer, home)
  });

  it("loaded on the home page, then a video is opened", () => {
    const f = fake();
    const session = createYoutubeSession(f.doc);
    tick(2_000);
    expect(session.videoRect()).toBeNull();
    watch(f.world, "bbbbbbbbbbb");
    tick(2_000);
    f.world.time = 3;
    f.world.lines = ["First line of the new video."];
    tick();
    expect(session.videoRect()).not.toBeNull();
    expect(session.cues().map((c) => c.text)).toEqual(["First line of the new video."]);
  });

  it("another video starts with no old cues, and old captions still on screen are ignored", () => {
    const { world, session } = opened();
    world.lines = ["Old film line."];
    world.time = 10;
    tick();
    expect(session.cues()).toHaveLength(1);
    const changed = vi.fn();
    session.onChange(changed);
    watch(world, "ccccccccccc");
    tick(); // the page moved but the old caption is still drawn
    expect(session.cues()).toEqual([]);
    expect(changed).toHaveBeenCalled();
    world.lines = []; // the page cleared the old caption while the new video loaded
    tick(2_000);
    world.lines = ["New film line."];
    tick();
    expect(session.cues().map((c) => c.text)).toEqual(["New film line."]);
  });

  it("an advertisement is not film time and shows no cues", () => {
    const { world, session } = opened();
    world.time = 20;
    world.lines = ["Film line."];
    tick();
    world.classes.add("ad-showing");
    world.time = 2; // the ad's own clock
    world.lines = ["Ad caption that must not become a cue."];
    tick(500);
    expect(session.timeMs()).toBeNull();
    expect(session.videoRect()).toBeNull();
    expect(session.cues()).toEqual([]);
    world.classes.delete("ad-showing");
    world.time = 21;
    world.lines = [];
    tick(500);
    expect(session.timeMs()).toBe(21_000);
    expect(session.cues().map((c) => c.text)).toEqual(["Film line."]);
  });

  it("says why there is nothing to show: captions off, no captions, live", () => {
    const { world, session } = opened();
    world.button = "off";
    expect(session.notice?.()).toBe("captionsOff");
    world.button = "none";
    expect(session.notice?.()).toBe("noCaptions");
    world.button = "on";
    expect(session.notice?.()).toBeNull();
    world.live = true;
    expect(session.notice?.()).toBe("live");
    tick();
    expect(world.sheets).toHaveLength(0); // on a live stream YouTube's own captions stay
  });

  it("does not read captions while the player is seeking", () => {
    const { world, session } = opened();
    world.seeking = true;
    world.time = 90;
    world.lines = ["Stale line from before the jump."];
    tick(500);
    expect(session.cues()).toEqual([]);
  });

  it("a stale line still drawn right after a seek is not recorded", () => {
    const { world, session, videoListeners } = opened();
    world.time = 90;
    world.lines = ["Line from before the jump."];
    for (const listener of videoListeners.get("seeked") ?? []) listener();
    tick(100);
    expect(session.cues()).toEqual([]);
    world.lines = []; // the page redraws within the settling time
    tick(500);
    world.lines = ["The real line at 90 s."];
    tick(100);
    expect(session.cues().map((c) => c.text)).toEqual(["The real line at 90 s."]);
  });

  it("two sessions in a row leave no listener or timer behind", () => {
    const f = fake();
    watch(f.world);
    createYoutubeSession(f.doc).dispose();
    createYoutubeSession(f.doc).dispose();
    expect(vi.getTimerCount()).toBe(0);
    expect(f.world.sheets).toHaveLength(0);
  });
});
