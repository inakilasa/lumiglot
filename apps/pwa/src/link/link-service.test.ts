import { newRoomSecret, type TransportHandlers, type TransportPort } from "@lumiglot/link";
import type { RelayCloseReason } from "@lumiglot/link-relay";
import { describe, expect, it } from "vitest";
import { LinkService, type LinkServiceDeps } from "./link-service";
import { type KeyValueStore, loadLink, type StoredLink } from "./link-store";

/** Rooms in memory, like the relay: frames go to the other sockets of the same room. */
class Hub {
  rooms = new Map<string, Set<TransportHandlers>>();
  maxDevices = 4;
  up = true;
  connects = 0;
  port(onClosed: (r: RelayCloseReason) => void): TransportPort {
    return {
      connect: (roomId, handlers) => {
        this.connects += 1;
        const room = this.rooms.get(roomId) ?? new Set();
        this.rooms.set(roomId, room);
        const full = room.size >= this.maxDevices;
        if (!this.up || full) {
          queueMicrotask(() => {
            onClosed(full ? "full" : "network");
            handlers.close();
          });
          return { send: () => undefined, close: () => undefined };
        }
        room.add(handlers);
        queueMicrotask(() => handlers.open());
        return {
          send: (text) => {
            for (const other of room)
              if (other !== handlers) queueMicrotask(() => other.frame(text));
          },
          close: () => void room.delete(handlers),
        };
      },
    };
  }
}

function memory(): KeyValueStore {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

let seed = 1;
function random(n: number): Uint8Array {
  return Uint8Array.from({ length: n }, () => {
    seed = (seed * 48271) % 2147483647;
    return seed & 255;
  });
}
const SECRET = newRoomSecret(() => new Uint8Array(32).fill(3));

function device(hub: Hub, name: string, clock: { now: number }, secret = SECRET) {
  const ticks: Array<() => void> = [];
  const page = { hidden: false, listeners: [] as Array<() => void> };
  const store = memory();
  const deps: LinkServiceDeps = {
    store,
    createTransport: (onClosed) => hub.port(onClosed),
    now: () => clock.now,
    random,
    every: (_ms, fn) => {
      ticks.push(fn);
      return () => ticks.splice(ticks.indexOf(fn), 1);
    },
    visibility: {
      hidden: () => page.hidden,
      onChange: (fn) => {
        page.listeners.push(fn);
        return () => undefined;
      },
    },
    online: () => hub.up,
  };
  const id = name.padEnd(22, "x");
  const link: StoredLink = { v: 1, secret, deviceId: id, label: name, pairedAt: 0, devices: [] };
  const service = new LinkService(link, deps);
  const setHidden = (hidden: boolean) => {
    page.hidden = hidden;
    for (const fn of page.listeners) fn();
  };
  return { service, store, ticks, setHidden };
}

async function settle(
  clock: { now: number },
  devices: Array<{ ticks: Array<() => void> }>,
  seconds = 3,
) {
  for (let i = 0; i < seconds * 4; i++) {
    for (let j = 0; j < 20; j++) await Promise.resolve();
    await new Promise((r) => setTimeout(r, 0));
    clock.now += 250;
    if (i % 4 === 3) for (const d of devices) for (const t of [...d.ticks]) t();
  }
}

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
