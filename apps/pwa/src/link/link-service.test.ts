import { describe, expect, it } from "vitest";
import { loadLink } from "./link-store";
import { device, Hub, SECRET, settle } from "./link-test-kit";

describe("link service", () => {
  it("two devices with the same secret link and remember each other", async () => {
    const hub = new Hub();
    const clock = { now: 1_000_000 };
    const a = device(hub, "iPad", clock);
    const b = device(hub, "iPhone", clock);
    await a.service.start();
    await b.service.start();
    await settle(clock, [a, b]);
    expect(a.service.snapshot().phase).toBe("linked");
    expect(b.service.snapshot().devices).toMatchObject([{ label: "iPad", connected: true }]);
    expect(b.service.snapshot().problem).toBeNull();
  });

  it("a fifth device hears 'full' and keeps working on its own", async () => {
    const hub = new Hub();
    hub.maxDevices = 0;
    const clock = { now: 0 };
    const a = device(hub, "PC", clock);
    await a.service.start();
    await settle(clock, [a], 1);
    expect(a.service.snapshot()).toMatchObject({ phase: "connecting", problem: "full" });
  });

  it("offline: says so, then links once the network is back", async () => {
    const hub = new Hub();
    hub.up = false;
    const clock = { now: 0 };
    const a = device(hub, "PC", clock);
    const b = device(hub, "iPad", clock);
    await a.service.start();
    await settle(clock, [a], 1);
    expect(a.service.snapshot().problem).toBe("offline");
    hub.up = true;
    await b.service.start();
    await settle(clock, [a, b], 40);
    expect(a.service.snapshot()).toMatchObject({ phase: "linked", problem: null });
  });

  it("does not connect while the page is hidden; connects when it shows again", async () => {
    const hub = new Hub();
    const clock = { now: 0 };
    const a = device(hub, "PC", clock);
    a.setHidden(true);
    await a.service.start();
    await settle(clock, [a], 2);
    expect(hub.rooms.values().next().value?.size ?? 0).toBe(0);
    a.setHidden(false);
    await settle(clock, [a], 1);
    expect([...hub.rooms.values()][0]?.size).toBe(1);
  });

  it("leaving says goodbye: the other device sees nobody left", async () => {
    const hub = new Hub();
    const clock = { now: 0 };
    const a = device(hub, "PC", clock);
    const b = device(hub, "iPad", clock);
    await a.service.start();
    await b.service.start();
    await settle(clock, [a, b]);
    await b.service.leave();
    await settle(clock, [a, b], 1);
    expect(a.service.snapshot().phase).toBe("standalone");
    expect(a.service.snapshot().devices[0]?.connected).toBe(false);
    expect(hub.connects).toBe(2);
  });

  it("replacing the secret moves to a new room and forgets the devices", async () => {
    const hub = new Hub();
    const clock = { now: 0 };
    const a = device(hub, "PC", clock);
    const b = device(hub, "iPad", clock);
    await a.service.start();
    await b.service.start();
    await settle(clock, [a, b]);
    expect(await a.service.replaceSecret()).toBe(true);
    expect(a.service.secret).not.toBe(SECRET);
    expect(loadLink(a.store)?.secret).toBe(a.service.secret);
    await settle(clock, [a, b], 2);
    expect(a.service.snapshot().devices).toEqual([]);
    expect(b.service.snapshot().phase).toBe("standalone");
  });

  it("renaming restarts with the new label, which the other device learns", async () => {
    const hub = new Hub();
    const clock = { now: 0 };
    const a = device(hub, "PC", clock);
    const b = device(hub, "iPad", clock);
    await a.service.start();
    await b.service.start();
    await settle(clock, [a, b]);
    expect(await a.service.rename("Salón")).toBe(true);
    await settle(clock, [a, b], 3);
    expect(loadLink(a.store)?.label).toBe("Salón");
    expect(b.service.snapshot().devices[0]?.label).toBe("Salón");
  });

  it("a disposed service never restarts, even from a rename already asked for", async () => {
    const hub = new Hub();
    const clock = { now: 0 };
    const a = device(hub, "PC", clock);
    await a.service.start();
    await settle(clock, [a], 1);
    const renaming = a.service.rename("Late");
    a.service.dispose();
    await renaming;
    expect(await a.service.rename("Later")).toBe(false);
    expect(await a.service.replaceSecret()).toBe(false);
    await settle(clock, [a], 2);
    expect(a.ticks).toEqual([]);
    expect([...hub.rooms.values()].every((room) => room.size === 0)).toBe(true);
  });

  it("unlink all also changes the device id; a failed save changes nothing", async () => {
    const hub = new Hub();
    const clock = { now: 0 };
    const a = device(hub, "PC", clock);
    await a.service.start();
    await settle(clock, [a], 1);
    const setItem = a.store.setItem;
    a.store.setItem = () => {
      throw new Error("quota");
    };
    expect(await a.service.replaceSecret()).toBe(false);
    expect(a.service.secret).toBe(SECRET);
    expect([...hub.rooms.values()][0]?.size).toBe(1); // still in its room
    a.store.setItem = setItem;
    expect(await a.service.replaceSecret()).toBe(true);
    const stored = loadLink(a.store);
    expect(stored?.secret).not.toBe(SECRET);
    expect(stored?.deviceId).not.toBe("PC".padEnd(22, "x"));
  });
});
