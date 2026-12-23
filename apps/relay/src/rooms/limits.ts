// Room limits (ADR-0009, M7c-T3). Legitimate traffic: ~1,000 frames for a 2-hour film with 3
// devices (~0.14 frames/s), plus one burst: a subtitle track (≤ ~150 chunks of ~33 KB) sent to
// up to 3 screens. Bursts are sized for that; sustained rates are ~15× the steady need.

export const ROOM_LIMITS = {
  /** Frames per socket: bucket size and refill per second. */
  frameBurst: 600,
  framesPerSecond: 2,
  /**
   * A new socket starts with this many frames, not a full bucket, so reconnecting cannot buy
   * 600 billed messages each time; a long-connected source has refilled to 600 (5 min).
   */
  frameStart: 200,
  /** UTF-16 code units per socket (frames are ASCII): bucket size and refill per second. */
  charBurst: 16 * 1024 * 1024,
  charsPerSecond: 64 * 1024,
  /** Connection attempts per room in one minute (reconnection backoff starts at 1 s). */
  joinsPerMinute: 20,
  /** A socket that sent no frame for this long is closed (keep-alive pings do not count). */
  idleMs: 10 * 60_000,
  /**
   * A socket with neither a frame nor a keep-alive ping for this long is dead (the adapter
   * pings every 40 s and gives up itself after 100 s): closed when the room is checked or
   * when a device wants to join, so a phone that dropped off cannot lock a full room.
   */
  staleMs: 100_000,
  /** How often the room looks for idle sockets while any is connected. */
  idleCheckMs: 5 * 60_000,
} as const;

/** Connection attempts per client network per minute, per Worker isolate (best effort). */
export const CLIENT_LIMITS = {
  attemptsPerMinute: 30,
  /** Oldest entries are evicted past this (none is kept longer than a minute anyway). */
  maxTrackedClients: 10_000,
} as const;
