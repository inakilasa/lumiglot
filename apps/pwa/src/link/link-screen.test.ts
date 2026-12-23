import type { CueAssembly } from "@lumiglot/link";
import { describe, expect, it } from "vitest";
import { clearLink, loadLink } from "./link-store";
import { claimTab, type TabLock } from "./link-tab";
import { device, FakeLock, Hub, settle } from "./link-test-kit";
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

  it("the snapshot follows the source and the film at once, not on the next second", async () => {
    const { clock, phone, tablet, all } = await pair();
    const seen: string[] = [];
    const watch = () => {
      const device = tablet.service.device;
      const snap = tablet.service.snapshot();
      if (device?.filmTime() == null) return;
      seen.push(`${snap.source}/${snap.film?.title ?? "-"}/${snap.sourceLeft}`);
    };
    tablet.service.subscribe(watch);
    const pd = phone.service.device;
    pd?.claimSource();
    pd?.provideCues("t1", wireCues(track as never));
    pd?.observe({ positionMs: 10_000, rate: 1, playing: true }, none, ref, false);
    for (let i = 0; i < 40; i++) {
      await settle(clock, [], 0.25); // a quarter of a second, no one-second tick
      if (i % 4 === 3) await settle(clock, all, 0); // ticks only
      for (const d of all) if (i % 4 === 3) for (const t of [...d.ticks]) t();
      watch();
    }
    expect(seen.length).toBeGreaterThan(0);
    expect(new Set(seen)).toEqual(new Set(["peer/Film/false"]));
  });

  it("nobody 'left' before there was a source", async () => {
    const { clock, phone, tablet, all } = await pair();
    expect(tablet.service.snapshot()).toMatchObject({ source: "none", sourceLeft: false });
    const pd = phone.service.device;
    pd?.claimSource();
    pd?.observe({ positionMs: 1_000, rate: 1, playing: true }, none, ref, false);
    await settle(clock, all, 5);
    await pd?.releaseSource();
    await settle(clock, all, 3);
    expect(tablet.service.snapshot()).toMatchObject({ source: "lost", sourceLeft: false });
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
    const lock = new FakeLock();
    const first = device(hub, "PC", clock, undefined, { tabLock: lock.tabs() });
    const second = device(hub, "PC2", clock, undefined, { tabLock: lock.tabs() });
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

  describe("two tabs of one device", () => {
    async function twoTabs() {
      const hub = new Hub();
      const clock = { now: 0 };
      const lock = new FakeLock();
      const a = device(hub, "PC", clock, undefined, { tabLock: lock.tabs() });
      const b = device(hub, "PC2", clock, undefined, { tabLock: lock.tabs() });
      await a.service.start();
      await b.service.start();
      await settle(clock, [a, b], 1);
      return { clock, a, b };
    }

    it("'use it here' takes the link; the other tab waits and does not take it back", async () => {
      const { clock, a, b } = await twoTabs();
      await b.service.takeOverTab();
      await settle(clock, [a, b], 3);
      expect(b.service.device).not.toBeNull();
      expect(b.service.snapshot().problem).toBeNull();
      expect(a.service.device).toBeNull();
      expect(a.service.snapshot().problem).toBe("other-tab");
      await settle(clock, [a, b], 90); // no ping-pong
      expect(b.service.device).not.toBeNull();
      expect(a.service.device).toBeNull();
    });

    it("a tab hidden for long yields to a visible one that waits", async () => {
      const { clock, a, b } = await twoTabs();
      a.setHidden(true);
      await settle(clock, [a, b], 20);
      expect(a.service.device).not.toBeNull(); // not long enough yet
      await settle(clock, [a, b], 20);
      expect(a.service.device).toBeNull();
      expect(b.service.device).not.toBeNull();
      expect(b.service.snapshot().problem).toBeNull();
    });

    it("a hidden tab holding the link keeps it when nobody waits, and a hidden waiter does not queue", async () => {
      const { clock, a, b } = await twoTabs();
      b.setHidden(true); // the waiter hides: it leaves the line
      a.setHidden(true);
      await settle(clock, [a, b], 60);
      expect(a.service.device).not.toBeNull();
      expect(b.service.device).toBeNull();
      b.setHidden(false); // visible again, it waits; the long-hidden holder lets go to it
      await settle(clock, [a, b], 3);
      expect(b.service.device).not.toBeNull();
      expect(a.service.device).toBeNull();
    });

    it("a tab that yielded comes back when it is visible and the link is free", async () => {
      const { clock, a, b } = await twoTabs();
      a.setHidden(true);
      await settle(clock, [a, b], 40);
      expect(a.service.device).toBeNull();
      b.service.stop(); // the visible tab closes
      a.setHidden(false);
      await settle(clock, [a, b], 3);
      expect(a.service.device).not.toBeNull();
    });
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
      lost: () => undefined,
    };
    expect(await claimTab(undefined, () => true, hooks)).toBe(true);
    let released = 0;
    const lock: TabLock = {
      tryAcquire: async () => () => void released++,
      acquire: async () => null,
      steal: async () => null,
      contended: async () => false,
    };
    expect(await claimTab(lock, () => false, hooks)).toBe(false);
    expect(released).toBe(1);
  });
});
