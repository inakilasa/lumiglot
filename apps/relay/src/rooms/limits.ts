// Room limits (ADR-0009, M7c-T3). Sized for a 2-hour film with 3 devices (~1,000 frames) with
// room for the one legitimate burst: a full subtitle track sent to two screens at once.

export const ROOM_LIMITS = {
  /** Frames per socket: bucket size and refill per second. */
  frameBurst: 300,
  framesPerSecond: 10,
  /** UTF-16 code units per socket (frames are ASCII): bucket size and refill per second. */
  charBurst: 10 * 1024 * 1024,
  charsPerSecond: 256 * 1024,
  /** Connection attempts per room in one minute (reconnection backoff starts at 1 s). */
  joinsPerMinute: 20,
  /** A socket that sent no frame for this long is closed (pings do not count). */
  idleMs: 10 * 60_000,
  /** How often the room looks for idle sockets while any is connected. */
  idleCheckMs: 5 * 60_000,
  /** Last-frame time is written to the socket attachment at most this often. */
  seenResolutionMs: 60_000,
} as const;

/** Connection attempts per client address per minute, per Worker isolate (best effort). */
export const CLIENT_LIMITS = {
  attemptsPerMinute: 30,
  /** The table is cleared when it grows past this (it never holds more than a minute). */
  maxTrackedClients: 10_000,
} as const;
