import { ANCHOR_KEEPALIVE_MS, DRIFT_RESEND_MS, SLEW_MS_PER_S, SNAP_MS } from "./limits.js";

/** The player's state without the instant it was seen. */
export type PlaybackState = Omit<FilmAnchor, "at">;

/** Film time at one instant of the source's clock. */
export interface FilmAnchor {
  positionMs: number;
  rate: number;
  playing: boolean;
  /** Source clock (ms). */
  at: number;
}

/** Film time the anchor predicts at a source-clock instant. */
export function filmTimeAt(anchor: FilmAnchor, sourceNow: number): number {
  if (!anchor.playing) return anchor.positionMs;
  return Math.max(0, anchor.positionMs + anchor.rate * (sourceNow - anchor.at));
}

export type PublishReason = "first" | "play-state" | "rate" | "jump" | "drift" | "keep-alive";

/**
 * Source side: decides when the observed playback state must be sent. Nothing is sent while
 * the prediction holds, except one keep-alive every 30 s.
 */
export function publishReason(last: FilmAnchor | null, observed: FilmAnchor): PublishReason | null {
  if (!last) return "first";
  if (last.playing !== observed.playing) return "play-state";
  if (Math.abs(last.rate - observed.rate) > 1e-6) return "rate";
  const error = Math.abs(filmTimeAt(last, observed.at) - observed.positionMs);
  if (error > SNAP_MS) return "jump";
  if (error > DRIFT_RESEND_MS) return "drift";
  if (observed.at - last.at >= ANCHOR_KEEPALIVE_MS) return "keep-alive";
  return null;
}

/**
 * Follower side: film time on this device from the source's anchor and the clock offset.
 * Small corrections glide (at most 5 % faster or slower) so subtitles never jump back and
 * forth; seeks, pauses and errors over a second snap once.
 */
export class FollowerClock {
  #anchor: FilmAnchor | null = null;
  /** displayed − target at `#biasAt` (local clock), shrinking towards 0. */
  #bias = 0;
  #biasAt = 0;
  #offsetMs = 0;
  #last: { errorMs: number; snapped: boolean; at: number } | null = null;

  get anchor(): FilmAnchor | null {
    return this.#anchor;
  }

  /** The last correction applied: how far off the clock was, whether it jumped, and when (local). */
  get lastCorrection(): { errorMs: number; snapped: boolean; at: number } | null {
    return this.#last;
  }

  /** New anchor or new offset estimate (peer − local). `snap` forces a jump (seek, rejoin). */
  update(anchor: FilmAnchor, offsetMs: number, localNow: number, snap = false): void {
    const shown = this.#anchor ? this.now(localNow) : null;
    this.#anchor = anchor;
    this.#offsetMs = offsetMs;
    const target = this.#target(localNow);
    const error = shown === null ? 0 : shown - target;
    const glide = !snap && anchor.playing && Math.abs(error) <= SNAP_MS;
    if (shown !== null) this.#last = { errorMs: Math.round(error), snapped: !glide, at: localNow };
    this.#bias = glide ? error : 0;
    this.#biasAt = localNow;
  }

  /** Film time to show now, or null before the first anchor. */
  now(localNow: number): number | null {
    if (!this.#anchor) return null;
    const elapsedS = Math.max(0, localNow - this.#biasAt) / 1000;
    const left = Math.max(0, Math.abs(this.#bias) - SLEW_MS_PER_S * elapsedS);
    return Math.max(0, this.#target(localNow) + Math.sign(this.#bias) * left);
  }

  #target(localNow: number): number {
    return this.#anchor ? filmTimeAt(this.#anchor, localNow + this.#offsetMs) : 0;
  }
}
