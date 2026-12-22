import { describe, expect, it } from "vitest";
import { CRASH_MARK_KEY, createCrashGuard } from "./crash-guard";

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

describe("crash guard (iPhone kills a page that uses too much memory)", () => {
  it("a mark left by a page that died while the model loaded or ran trips the next page", () => {
    const first = page();
    first.guard().arm("load");
    const next = page(Object.fromEntries(first.map));
    expect(next.guard().tripped()).toBe("load");
  });

  it("a clean end leaves no mark: disarm, page hidden, pagehide (reload or navigation)", () => {
    for (const end of ["disarm", "hide", "pagehide"] as const) {
      const p = page();
      const guard = p.guard();
      guard.arm("load");
      if (end === "disarm") guard.disarm();
      else p[end]();
      expect(p.map.has(CRASH_MARK_KEY)).toBe(false);
      expect(page(Object.fromEntries(p.map)).guard().tripped()).toBeUndefined();
    }
  });

  it("a tripped page keeps the mark (no crash loop every other visit) until cleared", () => {
    const p = page({ [CRASH_MARK_KEY]: "probe" });
    const guard = p.guard();
    p.pagehide();
    guard.disarm();
    expect(page(Object.fromEntries(p.map)).guard().tripped()).toBe("probe");
    guard.clear();
    expect(guard.tripped()).toBeUndefined();
    expect(p.map.has(CRASH_MARK_KEY)).toBe(false);
  });

  it("an unknown stored value still trips, and a blocked storage never throws", () => {
    expect(
      page({ [CRASH_MARK_KEY]: "<b>x</b>" })
        .guard()
        .tripped(),
    ).toBe("unknown");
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
    expect(blocked.tripped()).toBeUndefined();
    expect(() => blocked.arm("load")).not.toThrow();
    expect(() => blocked.disarm()).not.toThrow();
  });
});
