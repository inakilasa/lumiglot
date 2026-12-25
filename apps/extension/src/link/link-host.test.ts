import { describe, expect, it } from "vitest";
import type { FeedState, ToFeed } from "./feed-messages";
import { Hub, LINK, phone, random, settle } from "./host-test-kit";
import { LinkHost } from "./link-host";

const CAPS = { play: true, pause: true, seek: true };

function setup() {
  const hub = new Hub();
  const clock = { now: 1_000_000 };
  const ticks: Array<() => void> = [];
  const sent: Array<{ tabId: number; message: ToFeed }> = [];
  const host = new LinkHost({
    createTransport: (onClosed) => hub.port(onClosed),
    now: () => clock.now,
    random,
    every: (_ms, fn) => {
      ticks.push(fn);
      return () => ticks.splice(ticks.indexOf(fn), 1);
    },
    toFeed: (tabId, message) => sent.push({ tabId, message }),
    online: () => hub.up,
    changed: () => undefined,
  });
  return { hub, clock, ticks, sent, host };
}

const state = (positionMs: number, sampledAt: number, playing = true): FeedState => ({
  type: "link-state",
  positionMs,
  sampledAt,
  rate: 1,
  playing,
  caps: CAPS,
});

describe("LinkHost", () => {
  it("connects only when a tab is shared, and the phone follows its time and gets its subtitles", async () => {
    const { hub, clock, ticks, sent, host } = setup();
    expect(host.status().phase).toBe("off");
    expect(hub.rooms.size).toBe(0);
    const remote = await phone(hub, clock);
    ticks.push(() => remote.tick());
    await host.share(LINK, 7);
    expect(sent).toContainEqual({ tabId: 7, message: { type: "link-share", on: true } });
    await host.onTrack(7, {
      type: "link-track",
      title: "Film",
      lang: "en",
      cues: [{ s: 0, e: 600_000, text: "Hello there", n: "Hola" }],
    });
    host.onState(7, state(60_000, clock.now));
    await settle(clock, ticks, 4);
    remote.setScreen(true);
    await settle(clock, ticks, 4);
    expect(host.status()).toMatchObject({ phase: "linked", tabId: 7, devices: ["iPhone"] });
    expect(remote.film).toMatchObject({ title: "Film", lang: "en" });
    const time = remote.filmTime();
    expect(time).not.toBeNull();
    // 4 s of settling after the first report plus 4 more: the film went on.
    expect(Math.abs((time ?? 0) - (60_000 + 8_000))).toBeLessThan(300);
  });

  it("hands the phone's pause and seek to the shared tab only", async () => {
    const { hub, clock, ticks, sent, host } = setup();
    const remote = await phone(hub, clock);
    ticks.push(() => remote.tick());
    await host.share(LINK, 7);
    host.onState(7, state(10_000, clock.now));
    host.onState(8, state(99_000, clock.now)); // another tab: ignored
    await settle(clock, ticks, 4);
    expect(remote.command("pause")).toHaveProperty("id");
    await settle(clock, ticks, 1);
    expect(remote.command("seek", 30_000)).toHaveProperty("id");
    await settle(clock, ticks, 1);
    const commands = sent.filter((s) => s.message.type === "link-command");
    expect(commands).toEqual([
      { tabId: 7, message: { type: "link-command", kind: "pause" } },
      { tabId: 7, message: { type: "link-command", kind: "seek", positionMs: 30_000 } },
    ]);
  });

  it("moves the share to another tab and stops for good", async () => {
    const { hub, clock, ticks, sent, host } = setup();
    await host.share(LINK, 7);
    await host.share(LINK, 9);
    expect(sent).toContainEqual({ tabId: 7, message: { type: "link-share", on: false } });
    expect(host.tabId).toBe(9);
    await settle(clock, ticks, 1);
    await host.stop();
    expect(host.status()).toMatchObject({ phase: "off", tabId: null });
    expect(sent.at(-1)).toEqual({ tabId: 9, message: { type: "link-share", on: false } });
    expect(ticks).toHaveLength(0);
    expect([...hub.rooms.values()].every((room) => room.size === 0)).toBe(true);
  });

  it("says the relay refuses it after connections that never open, and recovers", async () => {
    const { hub, clock, ticks, host } = setup();
    hub.refuse = true;
    await host.share(LINK, 7);
    await settle(clock, ticks, 2);
    expect(host.status().problem).toBeNull(); // one failure is not enough to say so
    await settle(clock, ticks, 120);
    expect(host.status().problem).toBe("unreachable");
    hub.up = false;
    expect(host.status().problem).toBe("offline");
    hub.up = true;
    hub.refuse = false;
    await settle(clock, ticks, 40);
    expect(host.status().problem).toBeNull(); // the socket opened again (alone in the room)
  });
});
