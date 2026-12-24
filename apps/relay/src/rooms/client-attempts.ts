import { CLIENT_LIMITS } from "./limits";

const WINDOW_MS = 60_000;

/**
 * IPv4 address as is; IPv6 by its /64 (one subscriber usually gets a whole /64, so counting
 * single addresses would let one client rotate through 2^64 keys).
 */
export function clientKey(address: string): string {
  if (!address.includes(":")) return address;
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(address);
  if (mapped?.[1]) return mapped[1]; // IPv4-mapped: count it as the IPv4 address
  const [head = "", tail] = address.toLowerCase().split("::");
  const left = head === "" ? [] : head.split(":");
  const right = tail === undefined || tail === "" ? [] : tail.split(":");
  const missing = tail === undefined ? 0 : 8 - left.length - right.length;
  const groups = [...left, ...Array<string>(Math.max(0, missing)).fill("0"), ...right];
  return `${groups
    .slice(0, 4)
    .map((g) => g.replace(/^0+(?=.)/, ""))
    .join(":")}::/64`;
}

/**
 * Connection attempts per client network in a fixed one-minute window, in this Worker
 * isolate's memory only (never stored, never logged). Best effort: Cloudflare runs many
 * isolates, so this only slows down one client hammering one location. The strict limits are
 * per room, in the room itself.
 */
export class ClientAttempts {
  readonly #windows = new Map<string, { start: number; count: number }>();

  /** `perMinute` is only ever raised by the local end-to-end relay (vite.config.ts); deploys keep the default. */
  constructor(private readonly perMinute: number = CLIENT_LIMITS.attemptsPerMinute) {}

  allow(address: string, now: number): boolean {
    const client = clientKey(address);
    const window = this.#windows.get(client);
    if (!window || now - window.start >= WINDOW_MS) {
      this.#windows.delete(client);
      this.#makeRoom(now);
      this.#windows.set(client, { start: now, count: 1 });
      return true;
    }
    window.count += 1;
    return window.count <= this.perMinute;
  }

  /** Forgets expired windows, then the oldest ones (insertion order), never everyone. */
  #makeRoom(now: number): void {
    if (this.#windows.size < CLIENT_LIMITS.maxTrackedClients) return;
    for (const [client, window] of this.#windows) {
      if (now - window.start >= WINDOW_MS) this.#windows.delete(client);
    }
    for (const client of this.#windows.keys()) {
      if (this.#windows.size < CLIENT_LIMITS.maxTrackedClients) break;
      this.#windows.delete(client);
    }
  }
}
