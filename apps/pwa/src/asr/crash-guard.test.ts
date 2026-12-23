import { MOONSHINE_TINY, WHISPER_TINY } from "@lumiglot/sync";
import { describe, expect, it } from "vitest";
import { CRASH_MARK_KEY, createCrashGuard, parseMark } from "./crash-guard";

function page(stored: Record<string, string> = {}) {
  const map = new Map(Object.entries(stored));
  const storage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
  const listeners: Record<string, (() => void)[]> = {};
  const events = {
    addEventListener: (type: string, l: () => void) => {
      listeners[type] = [...(listeners[type] ?? []), l];
    },
  };
  let visibility: "visible" | "hidden" = "visible";
  const fire = (type: string) => {
    for (const l of listeners[type] ?? []) l();
  };
  return {
    map,
    guard: () => createCrashGuard({ storage, events, visibility: () => visibility }),
    hide() {
      visibility = "hidden";
      fire("visibilitychange");
    },
    pagehide: () => fire("pagehide"),
  };
}

const W = WHISPER_TINY;

describe("crash guard (iPhone kills a page that uses too much memory)", () => {
  it("a mark left by a page that died while a model loaded or ran names the model", () => {
    const first = page();
    first.guard().arm(MOONSHINE_TINY, "load");
    const next = page(Object.fromEntries(first.map));
    expect(next.guard().previous()).toEqual({ model: MOONSHINE_TINY, stage: "load" });
  });

  it("a clean end leaves no mark: disarm, page hidden, pagehide (reload or navigation)", () => {
    for (const end of ["disarm", "hide", "pagehide"] as const) {
      const p = page();
      const guard = p.guard();
      guard.arm(W, "load");
      if (end === "disarm") guard.disarm();
      else p[end]();
      expect(p.map.has(CRASH_MARK_KEY)).toBe(false);
      expect(page(Object.fromEntries(p.map)).guard().previous()).toBeUndefined();
    }
  });

  it("the previous mark stays in storage until recorded (settle), and arming waits for that", () => {
    const p = page({ [CRASH_MARK_KEY]: "probe" });
    const guard = p.guard();
    guard.arm(W, "session"); // refused: the previous mark is not recorded yet
    p.pagehide();
    expect(page(Object.fromEntries(p.map)).guard().previous()).toEqual({ stage: "probe" });
    guard.settle();
    expect(p.map.has(CRASH_MARK_KEY)).toBe(false);
    guard.arm(W, "session");
    expect(JSON.parse(p.map.get(CRASH_MARK_KEY) ?? "")).toEqual({ m: W, s: "session" });
  });

  it("legacy stage-only marks, JSON marks and garbage all parse", () => {
    expect(parseMark("first-window")).toEqual({ stage: "first-window" });
    expect(parseMark(JSON.stringify({ m: W, s: "read-files" }))).toEqual({
      model: W,
      stage: "read-files",
    });
    expect(parseMark(JSON.stringify({ m: "other", s: "load" }))).toEqual({ stage: "unknown" });
    expect(parseMark("<b>x</b>")).toEqual({ stage: "unknown" });
  });

  it("a blocked storage never throws", () => {
    const blocked = createCrashGuard({
      storage: {
        getItem: () => {
          throw new Error("blocked");
        },
        setItem: () => {
          throw new Error("blocked");
        },
        removeItem: () => {
          throw new Error("blocked");
        },
      },
      events: { addEventListener: () => undefined },
      visibility: () => "visible",
    });
    expect(blocked.previous()).toBeUndefined();
    expect(() => blocked.arm(W, "load")).not.toThrow();
    expect(() => blocked.disarm()).not.toThrow();
    expect(() => blocked.settle()).not.toThrow();
  });
});
