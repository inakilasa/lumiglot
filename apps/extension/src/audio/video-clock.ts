// Wall clock → the page video's own time (M8-T4). Sampled a few times a second; a stretch of steady
// playback at 1× (no pause, no seek, no other speed) gets one constant `video − wall`, so the jitter of
// `currentTime` does not reach the audio frames. Outside such a stretch the answer is null.

export interface VideoState {
  currentTime: number;
  paused: boolean;
  seeking: boolean;
  ended: boolean;
  playbackRate: number;
}

interface Stretch {
  fromWall: number;
  toWall: number;
  /** video ms − wall ms, median of the samples. */
  offset: number;
  diffs: number[];
}

/** Two samples further from one constant offset than this are a jump (a seek). */
const JUMP_MS = 150;
const KEEP_MS = 30_000;
const MAX_DIFFS = 40;
/** A sample is trusted this long after it (frames arrive a little later than they are heard). */
const REACH_MS = 400;

export type ClockWait = "paused" | "rate" | "seeking" | null;

export class VideoClock {
  private stretches: Stretch[] = [];
  private last: ClockWait = null;

  /** Why the clock cannot be used right now (null: playing at 1×). */
  get waiting(): ClockWait {
    return this.last;
  }

  sample(wall: number, video: VideoState): void {
    this.last = video.seeking
      ? "seeking"
      : video.paused || video.ended
        ? "paused"
        : Math.abs(video.playbackRate - 1) > 1e-3
          ? "rate"
          : null;
    this.stretches = this.stretches.filter((s) => wall - s.toWall <= KEEP_MS);
    if (this.last !== null) return;
    const diff = video.currentTime * 1000 - wall;
    const open = this.stretches.at(-1);
    if (open && wall - open.toWall <= REACH_MS && Math.abs(diff - open.offset) < JUMP_MS) {
      open.diffs = [...open.diffs.slice(-(MAX_DIFFS - 1)), diff];
      open.offset = median(open.diffs);
      open.toWall = wall;
      return;
    }
    this.stretches.push({ fromWall: wall, toWall: wall, offset: diff, diffs: [diff] });
  }

  /** Video time (ms) at wall time `wall`, or null when the video was not playing steadily then. */
  toVideo(wall: number): number | null {
    for (const [i, s] of this.stretches.entries()) {
      // A stretch followed by a jump (a seek) reaches no further than its last sample: the seek
      // happened somewhere after it, so a frame there may be on either side of it.
      const next = this.stretches[i + 1];
      const jumped = next !== undefined && Math.abs(next.offset - s.offset) >= JUMP_MS;
      if (wall >= s.fromWall && wall <= s.toWall + (jumped ? 0 : REACH_MS)) return wall + s.offset;
    }
    return null;
  }
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}
