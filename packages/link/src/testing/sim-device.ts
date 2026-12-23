import { deriveRoomKeys, type RandomBytes, randomId } from "../crypto.js";
import { LinkDevice } from "../device.js";
import { LinkPeer } from "../peer.js";
import type { Role } from "../protocol.js";
import { type PathConditions, type SimNetwork, seeded } from "./sim-network.js";

/** A device clock that is wrong (offset), drifts (ppm) and may stop while the phone sleeps. */
export class SimClock {
  readonly #net: SimNetwork;
  readonly #offsetMs: number;
  readonly #ppm: number;
  #paused = 0;
  #pausedAt: number | null = null;

  constructor(net: SimNetwork, offsetMs: number, ppm: number) {
    this.#net = net;
    this.#offsetMs = offsetMs;
    this.#ppm = ppm;
  }

  now = (): number => {
    const t = (this.#pausedAt ?? this.#net.now) - this.#paused;
    return this.#offsetMs + t * (1 + this.#ppm / 1e6);
  };

  /** Like `performance.now()` on a suspended page: time stops, then goes on from there. */
  pause(): void {
    this.#pausedAt ??= this.#net.now;
  }

  resume(): void {
    if (this.#pausedAt === null) return;
    this.#paused += this.#net.now - this.#pausedAt;
    this.#pausedAt = null;
  }
}

export interface SimDeviceOptions {
  name: string;
  roles: Role[];
  path: PathConditions;
  clockOffsetMs: number;
  clockPpm: number;
  seed: number;
}

export function seededBytes(seed: number): RandomBytes {
  const next = seeded(seed);
  return (length) => Uint8Array.from({ length }, () => Math.floor(next() * 256));
}

export async function simDevice(
  net: SimNetwork,
  secret: Uint8Array,
  options: SimDeviceOptions,
): Promise<{ device: LinkDevice; clock: SimClock; name: string }> {
  const clock = new SimClock(net, options.clockOffsetMs, options.clockPpm);
  const random = seededBytes(options.seed);
  const peer = new LinkPeer({
    keys: await deriveRoomKeys(secret),
    transport: net.node(options.name, options.path),
    deviceId: randomId(random),
    roles: options.roles,
    label: options.name,
    now: clock.now,
    random,
  });
  return { device: new LinkDevice(peer), clock, name: options.name };
}
