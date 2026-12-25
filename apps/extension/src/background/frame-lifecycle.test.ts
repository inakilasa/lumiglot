import { describe, expect, it } from "vitest";
import { pendingFrameKey } from "../shared/frames";
import {
  dropFramesWithoutPermission,
  type FrameDeps,
  finishPendingFrames,
  unregisterUnused,
} from "./frame-lifecycle";

const PAGE = "https://page.example";
const OTHER = "https://other.example";
const PLAYER = "https://player.example";
const PLAYER_PATTERN = "https://player.example/*";

function fake(initial: Record<string, unknown>, now = 1_000) {
  const store: Record<string, unknown> = { ...initial };
  const calls: string[] = [];
  const deps: FrameDeps = {
    now: () => now,
    all: async () => ({ ...store }),
    set: async (items) => void Object.assign(store, items),
    remove: async (keys) => {
      for (const key of keys) delete store[key];
    },
    enableFrame: async (frame, tabId) => void calls.push(`enable ${frame} ${tabId}`),
    disableFrame: async (frame) => void calls.push(`disable ${frame}`),
  };
  return { store, calls, deps };
}

describe("finishPendingFrames", () => {
  it("allows the frame inside that page only, once the permission arrives", async () => {
    const f = fake({
      [`site:${PAGE}`]: { enabled: true },
      [pendingFrameKey(PAGE, PLAYER)]: { tabId: 4, at: 900 },
    });
    await finishPendingFrames(f.deps, [PLAYER_PATTERN]);
    expect(f.store[`site:${PAGE}`]).toEqual({ enabled: true, frames: { [PLAYER]: {} } });
    expect(f.store[`site:${PLAYER}`]).toBeUndefined(); // the frame's site is NOT turned on as a page
    expect(f.calls).toEqual([`enable ${PLAYER} 4`]);
    expect(f.store[pendingFrameKey(PAGE, PLAYER)]).toBeUndefined();
  });

  it("forgets stale or broken requests, and does nothing for a page turned off meanwhile", async () => {
    const f = fake(
      {
        [`site:${PAGE}`]: { enabled: false },
        [pendingFrameKey(PAGE, PLAYER)]: { tabId: 4, at: 100_000 },
        [pendingFrameKey(OTHER, PLAYER)]: { tabId: 4, at: 1 },
        "pendingframe:bad": { tabId: 4, at: 100_000 },
      },
      100_000,
    );
    await finishPendingFrames(f.deps, [PLAYER_PATTERN]);
    expect(f.calls).toEqual([]);
    expect(Object.keys(f.store)).toEqual([`site:${PAGE}`]);
  });
});

describe("dropFramesWithoutPermission and unregisterUnused", () => {
  it("drops the frame everywhere when its permission is removed", async () => {
    const f = fake({
      [`site:${PAGE}`]: { enabled: true, frames: { [PLAYER]: {} } },
      [`site:${OTHER}`]: { enabled: true, frames: { [PLAYER]: {}, "https://keep.example": {} } },
    });
    await dropFramesWithoutPermission(f.deps, [PLAYER_PATTERN]);
    expect(f.store[`site:${PAGE}`]).toEqual({ enabled: true, frames: {} });
    expect(f.store[`site:${OTHER}`]).toEqual({
      enabled: true,
      frames: { "https://keep.example": {} },
    });
    expect(f.calls).toEqual([`disable ${PLAYER}`]);
  });

  it("keeps a frame script another page still needs", async () => {
    const f = fake({
      [`site:${PAGE}`]: { enabled: false, frames: { [PLAYER]: {} } },
      [`site:${OTHER}`]: { enabled: true, frames: { [PLAYER]: {} } },
    });
    await unregisterUnused(f.deps, [PLAYER]);
    expect(f.calls).toEqual([]);
    f.store[`site:${OTHER}`] = { enabled: true };
    await unregisterUnused(f.deps, [PLAYER]);
    expect(f.calls).toEqual([`disable ${PLAYER}`]);
  });
});
