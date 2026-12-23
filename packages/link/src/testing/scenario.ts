import type { LinkDevice } from "../device.js";
import type { Capabilities } from "../protocol.js";
import { type SimClock, seededBytes, simDevice } from "./sim-device.js";
import { HOME_WIFI, type PathConditions, SimNetwork } from "./sim-network.js";
import { FULL_CAPS_FOR_TESTS, SimPlayer } from "./sim-player.js";

export interface SimHandle {
  name: string;
  device: LinkDevice;
  clock: SimClock;
  suspended: boolean;
}

export const PHONE_PATH: PathConditions = {
  latencyMs: 40,
  jitterMs: 60,
  spike: 0.05,
  loss: 0.02,
  duplicate: 0.01,
  asymmetryMs: 20,
};

/**
 * PC (source, a browser player that accepts play/pause/seek), iPad (screen) and iPhone
 * (remote), each with a wrong, drifting clock, all through one simulated relay room.
 */
export async function threeDevices(seed: number, caps: Capabilities = FULL_CAPS_FOR_TESTS) {
  const net = new SimNetwork(seed);
  const secret = seededBytes(seed + 1)(32);
  const make = (
    name: string,
    roles: Parameters<typeof simDevice>[2]["roles"],
    path: PathConditions,
    clockOffsetMs: number,
    clockPpm: number,
    s: number,
  ) => simDevice(net, secret, { name, roles, path, clockOffsetMs, clockPpm, seed: seed * 10 + s });
  const pc = await make(
    "pc",
    ["source"],
    { ...HOME_WIFI, latencyMs: 12 },
    1_700_000_000_000,
    35,
    1,
  );
  const ipad = await make("ipad", ["screen"], HOME_WIFI, 1_700_000_093_456, -48, 2);
  const iphone = await make("iphone", ["remote"], PHONE_PATH, 1_699_999_000_123, 80, 3);
  const handles: SimHandle[] = [pc, ipad, iphone].map((d) => ({ ...d, suspended: false }));
  const player = new SimPlayer();
  const source = handles[0] as SimHandle;
  source.device.onCommand = (command) => player.apply(command, net.now);
  for (const h of handles) h.device.peer.pair();
  source.device.claimSource();
  player.play(0, net.now);
  every(net, 1_000, () => {
    for (const h of handles) if (!h.suspended) h.device.tick();
  });
  every(net, 250, () =>
    source.device.observe(player.state(net.now), caps, player.track, player.held),
  );
  const settle = async () => {
    for (const h of handles) await h.device.peer.settled();
  };
  return { net, handles, player, settle, secret };
}

export function every(net: SimNetwork, periodMs: number, run: () => void): void {
  net.at(net.now + periodMs, () => {
    run();
    every(net, periodMs, run);
  });
}

export interface ErrorStats {
  samples: number;
  p50: number;
  p95: number;
  max: number;
}

export function stats(errors: number[]): ErrorStats {
  const sorted = errors.map(Math.abs).sort((a, b) => a - b);
  const pick = (q: number) =>
    sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? 0;
  return { samples: sorted.length, p50: pick(0.5), p95: pick(0.95), max: pick(1) };
}
