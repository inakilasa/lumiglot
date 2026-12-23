import { CLIENT_LIMITS } from "./limits";

const WINDOW_MS = 60_000;

/**
 * Connection attempts per client address in a fixed one-minute window, in this Worker
 * isolate's memory only (never stored, never logged). Best effort: Cloudflare runs many
 * isolates, so this only slows down one client hammering one location. The strict limits are
 * per room, in the room itself.
 */
export class ClientAttempts {
  readonly #windows = new Map<string, { start: number; count: number }>();

  allow(client: string, now: number): boolean {
    if (this.#windows.size >= CLIENT_LIMITS.maxTrackedClients) this.#forgetOld(now);
    const window = this.#windows.get(client);
    if (!window || now - window.start >= WINDOW_MS) {
      this.#windows.set(client, { start: now, count: 1 });
      return true;
    }
    window.count += 1;
    return window.count <= CLIENT_LIMITS.attemptsPerMinute;
  }

  #forgetOld(now: number): void {
    for (const [client, window] of this.#windows) {
      if (now - window.start >= WINDOW_MS) this.#windows.delete(client);
    }
    if (this.#windows.size >= CLIENT_LIMITS.maxTrackedClients) this.#windows.clear();
  }
}
