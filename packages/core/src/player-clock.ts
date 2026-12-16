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
 * Builds a jump target from what a viewer reads off the TV, typed in separate fields so a
 * phone's numeric keypad (no ":") is enough. Empty fields count as 0; minutes may exceed 59
 * only when hours are empty ("65" min). Returns ms, or null when malformed or beyond MAX_MEDIA_MS.
 */
export function jumpTimeFromParts(parts: {
  hours: string;
  minutes: string;
  seconds: string;
}): number | null {
  const fields = [parts.hours, parts.minutes, parts.seconds].map((f) => f.trim());
  if (fields.every((f) => f === "") || fields.some((f) => f !== "" && !/^\d{1,4}$/.test(f)))
    return null;
  const [h, m, sec] = fields.map((f) => (f === "" ? 0 : Number(f))) as [number, number, number];
  if (sec >= 60 || (fields[0] !== "" && m >= 60)) return null;
  const ms = ((h * 60 + m) * 60 + sec) * 1000;
  return ms <= MAX_MEDIA_MS ? ms : null;
}
