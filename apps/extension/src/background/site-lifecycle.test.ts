import { describe, expect, it } from "vitest";
import { pendingKey } from "../shared/sites";
import { dropSitesWithoutPermission, finishPending, type LifecycleDeps } from "./site-lifecycle";

const ORIGIN = "https://film.example";
const PATTERN = "https://film.example/*";

function fake(initial: Record<string, unknown>, permitted: string[] = [], now = 1_000) {
  const store: Record<string, unknown> = { ...initial };
  const calls: string[] = [];
  let failEnable = false;
  const deps: LifecycleDeps = {
    now: () => now,
    all: async () => ({ ...store }),
    set: async (items) => void Object.assign(store, items),
    remove: async (keys) => {
      for (const key of keys) delete store[key];
    },
    hasPermission: async (pattern) => permitted.includes(pattern),
    enable: async (origin, tabId) => {
      calls.push(`enable ${origin} ${tabId}`);
      if (failEnable) throw new Error("no tab");
    },
    disable: async (origin) => void calls.push(`disable ${origin}`),
  };
  return { store, calls, deps, failEnable: () => (failEnable = true) };
}

describe("the popup was closed by the browser's permission prompt", () => {
  it("turns the site on when the permission arrives", async () => {
    const f = fake({ [pendingKey(ORIGIN)]: { tabId: 7, at: 900 } });
    await finishPending(f.deps, [PATTERN]);
    expect(f.calls).toEqual([`enable ${ORIGIN} 7`]);
    expect(f.store[`site:${ORIGIN}`]).toEqual({ enabled: true });
    expect(f.store[pendingKey(ORIGIN)]).toBeUndefined();
  });

  it("keeps the site's saved place", async () => {
    const placement = { left: 0.1, bottom: 0.2, width: 0.5 };
    const f = fake({
      [pendingKey(ORIGIN)]: { tabId: 1, at: 900 },
      [`site:${ORIGIN}`]: { enabled: false, placement },
    });
    await finishPending(f.deps, [PATTERN]);
    expect(f.store[`site:${ORIGIN}`]).toEqual({ enabled: true, placement });
  });

  it("ignores a permission for another site", async () => {
    const f = fake({ [pendingKey(ORIGIN)]: { tabId: 7, at: 900 } });
    await finishPending(f.deps, ["https://other.example/*"]);
    expect(f.calls).toEqual([]);
    expect(f.store[pendingKey(ORIGIN)]).toBeDefined();
  });

  it("forgets a request nobody answered and never acts on it", async () => {
    const f = fake({ [pendingKey(ORIGIN)]: { tabId: 7, at: 0 } }, [], 10 * 60_000);
    await finishPending(f.deps, [PATTERN]);
    expect(f.calls).toEqual([]);
    expect(f.store[pendingKey(ORIGIN)]).toBeUndefined();
    expect(f.store[`site:${ORIGIN}`]).toBeUndefined();
  });

  it("undoes the flag when the box cannot be started", async () => {
    const f = fake({ [pendingKey(ORIGIN)]: { tabId: 7, at: 900 } });
    f.failEnable();
    await finishPending(f.deps, [PATTERN]);
    expect(f.store[`site:${ORIGIN}`]).toEqual({ enabled: false });
  });

  it("ignores junk under the pending prefix", async () => {
    const f = fake({ "pending:not a url": 1, [pendingKey(ORIGIN)]: "junk" });
    await finishPending(f.deps, [PATTERN]);
    expect(f.calls).toEqual([]);
    expect(Object.keys(f.store)).toEqual([]);
  });
});

describe("the permission goes away", () => {
  it("turns off the site named by the browser", async () => {
    const f = fake({
      [`site:${ORIGIN}`]: { enabled: true },
      "site:https://b.example": { enabled: true },
    });
    await dropSitesWithoutPermission(f.deps, [PATTERN]);
    expect(f.store[`site:${ORIGIN}`]).toEqual({ enabled: false });
    expect(f.store["site:https://b.example"]).toEqual({ enabled: true });
    expect(f.calls).toEqual([`disable ${ORIGIN}`]);
  });

  it("at start, turns off sites whose permission is gone and keeps the others", async () => {
    const f = fake(
      { [`site:${ORIGIN}`]: { enabled: true }, "site:https://b.example": { enabled: true } },
      ["https://b.example/*"],
    );
    await dropSitesWithoutPermission(f.deps);
    expect(f.store[`site:${ORIGIN}`]).toEqual({ enabled: false });
    expect(f.store["site:https://b.example"]).toEqual({ enabled: true });
  });
});
