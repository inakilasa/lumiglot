import { BACKOFF_BASE_MS, BACKOFF_MAX_MS } from "./limits.js";

/**
 * Reconnection delay: exponential with full jitter (1 s, 2 s, 4 s … capped at 30 s), so a
 * relay hiccup does not make every phone retry at the same instant. `random` in [0, 1).
 */
export function reconnectDelay(attempt: number, random: number): number {
  const ceiling = Math.min(BACKOFF_MAX_MS, BACKOFF_BASE_MS * 2 ** Math.min(attempt, 16));
  return Math.floor(Math.max(0, Math.min(1, random)) * ceiling);
}
