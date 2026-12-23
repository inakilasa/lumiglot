import { newRoomSecret, type TransportHandlers, type TransportPort } from "@lumiglot/link";
import type { RelayCloseReason } from "@lumiglot/link-relay";
import { LinkService, type LinkServiceDeps } from "./link-service";
import { type KeyValueStore, type StoredLink, saveLink } from "./link-store";

/** Rooms in memory, like the relay: frames go to the other sockets of the same room. */
export class Hub {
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

export function memory(): KeyValueStore {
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
export const SECRET = newRoomSecret(() => new Uint8Array(32).fill(3));

export function device(
  hub: Hub,
  name: string,
  clock: { now: number },
  secret = SECRET,
  extra: Partial<LinkServiceDeps> = {},
) {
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
    ...extra,
  };
  const id = name.padEnd(22, "x");
  const link: StoredLink = { v: 1, secret, deviceId: id, label: name, pairedAt: 0, devices: [] };
  saveLink(link, store);
  const service = new LinkService(link, deps);
  const setHidden = (hidden: boolean) => {
    page.hidden = hidden;
    for (const fn of page.listeners) fn();
  };
  return { service, store, ticks, setHidden };
}

export async function settle(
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
