// The "second screen" clock: follows the film playing elsewhere (TV, cinema) by wall time.
// Pure functions with an explicit `now` (ms) so the UI and tests control time.

export interface ClockState {
  running: boolean;
  /** Media time at `baseWallMs`. */
  baseMediaMs: number;
  /** Wall-clock time (e.g. performance.now()) when the base was set. */
  baseWallMs: number;
}

export const STOPPED_CLOCK: ClockState = { running: false, baseMediaMs: 0, baseWallMs: 0 };

/** Longest film we accept: protects against typos like jumping to minute 99999. */
export const MAX_MEDIA_MS = 12 * 60 * 60 * 1000;

const clampMedia = (ms: number) =>
  Number.isFinite(ms) ? Math.min(Math.max(0, Math.round(ms)), MAX_MEDIA_MS) : 0;

export function mediaTime(clock: ClockState, now: number): number {
  const elapsed = clock.running ? Math.max(0, now - clock.baseWallMs) : 0;
  return clampMedia(clock.baseMediaMs + elapsed);
}

export function startClock(clock: ClockState, now: number): ClockState {
  return clock.running ? clock : { running: true, baseMediaMs: clock.baseMediaMs, baseWallMs: now };
}

export function pauseClock(clock: ClockState, now: number): ClockState {
  return { running: false, baseMediaMs: mediaTime(clock, now), baseWallMs: now };
}

/** Jump to a media time, keeping running/paused as it was. */
export function seekClock(clock: ClockState, mediaMs: number, now: number): ClockState {
  return { running: clock.running, baseMediaMs: clampMedia(mediaMs), baseWallMs: now };
}

/** Shift by ±delta (e.g. ±500 ms when subtitles come early/late). */
export function nudgeClock(clock: ClockState, deltaMs: number, now: number): ClockState {
  return seekClock(clock, mediaTime(clock, now) + deltaMs, now);
}

/** "I hear this line now": the line's start is the current moment, and the clock runs. */
export function syncToLine(clock: ClockState, lineStartMs: number, now: number): ClockState {
  return startClock(seekClock({ ...clock, running: false }, lineStartMs, now), now);
}

/** mm:ss or h:mm:ss for display. */
export function formatClock(ms: number): string {
  const total = Math.floor(clampMedia(ms) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/**
 * Parses what a viewer reads off the TV: "65" (minutes), "1:05" (m:ss) or "1:02:05" (h:mm:ss).
 * Returns ms, or null when malformed or beyond MAX_MEDIA_MS.
 */
export function parseJumpTime(input: string): number | null {
  const parts = input.trim().split(":");
  if (parts.length > 3 || parts.some((p) => !/^\d{1,4}$/.test(p))) return null;
  const numbers = parts.map(Number);
  if (numbers.slice(1).some((n) => n >= 60)) return null;
  const [a = 0, b = 0, c = 0] = numbers;
  const seconds =
    parts.length === 1 ? a * 60 : parts.length === 2 ? a * 60 + b : a * 3600 + b * 60 + c;
  const ms = seconds * 1000;
  return ms <= MAX_MEDIA_MS ? ms : null;
}
