// Test helpers for the link host: rooms in memory (like the relay) and a phone built from the same
// link package the PWA uses. Not shipped (only imported by tests).
import {
  deriveRoomKeys,
  LinkDevice,
  LinkPeer,
  newRoomSecret,
  parseRoomSecret,
  type TransportHandlers,
  type TransportPort,
} from "@lumiglot/link";
import { countCrypto, settle as settleWork } from "@lumiglot/link/testing";
import type { RelayCloseReason } from "@lumiglot/link-relay";
import type { ExtensionLink } from "./link-store";

countCrypto();

export class Hub {
  rooms = new Map<string, Set<TransportHandlers>>();
  up = true;
  /** Online, but the relay closes every socket before it opens (an origin it does not allow). */
  refuse = false;
  port(onClosed: (reason: RelayCloseReason) => void = () => undefined): TransportPort {
    return {
      connect: (roomId, handlers) => {
        const room = this.rooms.get(roomId) ?? new Set();
        this.rooms.set(roomId, room);
        if (!this.up || this.refuse) {
          queueMicrotask(() => {
            onClosed("network");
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

let seed = 7;
export function random(n: number): Uint8Array {
  return Uint8Array.from({ length: n }, () => {
    seed = (seed * 48271) % 2147483647;
    return seed & 255;
  });
}

export const SECRET = newRoomSecret(() => new Uint8Array(32).fill(5));
export const LINK: ExtensionLink = {
  v: 1,
  secret: SECRET,
  deviceId: "extension-device-00000",
  label: "Chrome",
  pairedAt: 0,
};

/** The phone: a follower in the same room, ticked by the test. */
export async function phone(hub: Hub, clock: { now: number }): Promise<LinkDevice> {
  const secret = parseRoomSecret(SECRET);
  if (!secret) throw new Error("bad secret");
  const peer = new LinkPeer({
    keys: await deriveRoomKeys(secret),
    transport: hub.port(),
    deviceId: "phone-device-000000000",
    roles: [],
    label: "iPhone",
    now: () => clock.now,
    random,
  });
  const device = new LinkDevice(peer);
  peer.pair();
  return device;
}

/** Lets promises, microtasks and crypto calls finish (the clock must not run past them), then moves the clock and ticks, `seconds` times. */
export async function settle(
  clock: { now: number },
  ticks: Array<() => void>,
  seconds = 3,
): Promise<void> {
  for (let i = 0; i < seconds * 4; i++) {
    await settleWork(5);
    clock.now += 250;
    if (i % 4 === 3) for (const tick of [...ticks]) tick();
  }
}
