import type { CueAssembly } from "@lumiglot/link";
import { describe, expect, it } from "vitest";
import { clearLink, loadLink } from "./link-store";
import { claimTab, type TabLock } from "./link-tab";
import { device, Hub, settle } from "./link-test-kit";
import { wireCues } from "./wire-cues";

const track = {
  id: "t".repeat(40),
  lang: "en",
  title: "Film",
  source: { provider: "upload", ref: "x" },
  cues: [
    { id: "a", startMs: 1_000, endMs: 3_000, text: "Wake up, Neo." },
    { id: "b", startMs: 4_000, endMs: 3_500, text: "x".repeat(2_000) },
  ],
  createdAt: 0,
  native: {
    lang: "es",
    source: { provider: "upload", ref: "y" },
    offsetMs: 0,
    createdAt: 0,
    lines: [{ primaryIds: ["a"], native: ["Despierta, Neo."] }],
  },
};

describe("wireCues", () => {
  it("carries the native line, caps long text and never ends before it starts", () => {
    const cues = wireCues(track as never);
    expect(cues[0]).toEqual({ s: 1_000, e: 3_000, text: "Wake up, Neo.", n: "Despierta, Neo." });
    expect(cues[1]?.text).toHaveLength(1_000);
    expect(cues[1]?.e).toBe(4_000);
    expect(cues[1]).not.toHaveProperty("n");
  });
});

describe("a phone as source, a tablet as screen (in-memory room)", () => {
  async function pair() {
    const hub = new Hub();
    const clock = { now: 5_000_000 };
    const phone = device(hub, "iPhone", clock);
    const tablet = device(hub, "iPad", clock);
    await phone.service.start();
    await tablet.service.start();
    await settle(clock, [phone, tablet], 2);
    return { clock, phone, tablet, all: [phone, tablet] };
  }
  const ref = { id: "t1", title: "Film", lang: "en" };
  const none = { play: false, pause: false, seek: false };

  it("the screen gets the film, its time, the held state and the subtitles; memory only", async () => {
    const { clock, phone, tablet, all } = await pair();
    const got: CueAssembly[] = [];
    const stop = tablet.service.startScreen((_t, r) => void got.push(r));
    const pd = phone.service.device;
    pd?.claimSource();
    pd?.provideCues("t1", wireCues(track as never));
    pd?.observe({ positionMs: 10_000, rate: 1, playing: true }, none, ref, false);
    await settle(clock, all, 30);
    const snap = tablet.service.snapshot();
    expect(snap).toMatchObject({ source: "peer", film: { title: "Film", lang: "en" } });
    expect(phone.service.snapshot().film).toBeNull(); // the source itself is not offered a screen
    expect(tablet.service.device?.filmTime()).toBeGreaterThan(10_000);
    expect(got.at(-1)).toMatchObject({ status: "done" });
    pd?.observe({ positionMs: 12_000, rate: 1, playing: true }, none, ref, true);
    await settle(clock, all, 3);
    expect(tablet.service.device?.held).toBe(true);
    stop();
    expect(tablet.service.device?.facts().screen).toBe(false);
    expect(tablet.store.getItem("lumiglot.link") ?? "").not.toContain("Wake up");
  });

  it("a restart of the service (a rename) keeps the screen role", async () => {
    const { clock, tablet, all } = await pair();
    tablet.service.startScreen(() => undefined);
    await tablet.service.rename("Salón");
    await settle(clock, all, 2);
    expect(tablet.service.device?.facts().screen).toBe(true);
  });

  it("a second tab waits for the first, then links by itself", async () => {
    const hub = new Hub();
    const clock = { now: 0 };
    let holder: (() => void) | null = null;
    const waiting: Array<(release: (() => void) | null) => void> = [];
    const lock: TabLock = {
      tryAcquire: async () => {
        if (holder) return null;
        holder = () => {
          holder = null;
          waiting.shift()?.(() => undefined);
        };
        return holder;
      },
      acquire: () => new Promise((resolve) => waiting.push(resolve)),
    };
    const first = device(hub, "PC", clock, undefined, { tabLock: lock });
    const second = device(hub, "PC2", clock, undefined, { tabLock: lock });
    await first.service.start();
    await second.service.start();
    await settle(clock, [first, second], 1);
    expect(first.service.device).not.toBeNull();
    expect(second.service.device).toBeNull();
    expect(second.service.snapshot().problem).toBe("other-tab");
    first.service.stop();
    await settle(clock, [second], 2);
    expect(second.service.device).not.toBeNull();
    expect(second.service.snapshot().problem).toBeNull();
  });
});

describe("a stale tab", () => {
  it("never writes an unlinked or replaced link back, and stops", async () => {
    const hub = new Hub();
    const clock = { now: 0 };
    const a = device(hub, "PC", clock);
    const b = device(hub, "iPad", clock);
    await a.service.start();
    await b.service.start();
    await settle(clock, [a, b], 2);
    clearLink(a.store); // another tab of the same device unlinked it
    await settle(clock, [a, b], 70);
    expect(loadLink(a.store)).toBeNull();
    expect(a.service.device).toBeNull();
  });
});

describe("claimTab", () => {
  it("without Web Locks it just goes ahead; a stale start gives the lock back", async () => {
    const hooks = {
      keep: () => undefined,
      waiting: () => undefined,
      granted: async () => undefined,
    };
    expect(await claimTab(undefined, () => true, hooks)).toBe(true);
    let released = 0;
    const lock: TabLock = {
      tryAcquire: async () => () => void released++,
      acquire: async () => null,
    };
    expect(await claimTab(lock, () => false, hooks)).toBe(false);
    expect(released).toBe(1);
  });
});
