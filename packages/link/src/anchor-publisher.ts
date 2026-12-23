import { type FilmAnchor, filmTimeAt, type PlaybackState, publishReason } from "./film-clock.js";
import {
  type AnchorMessage,
  type Capabilities,
  NO_CAPABILITIES,
  type TrackRef,
} from "./protocol.js";

/** What the source says about the film besides its position (changes are sent at once). */
export interface AnchorMeta {
  caps: Capabilities;
  track: TrackRef | null;
  held: boolean;
}

/** Source side: decides when the observed state becomes a new anchor and numbers them. */
export class AnchorPublisher {
  #last: AnchorMessage | null = null;
  #caps: Capabilities = NO_CAPABILITIES;
  #unrepeated: AnchorMessage | null = null;

  get last(): AnchorMessage | null {
    return this.#last;
  }

  /** Capabilities last declared (they survive a new claim, the anchor does not). */
  get caps(): Capabilities {
    return this.#caps;
  }

  get held(): boolean {
    return this.#last?.held === true;
  }

  /** The player as the last anchor predicts it: re-observing it sends the keep-alive when due. */
  prediction(now: number): (AnchorMeta & { state: PlaybackState }) | null {
    const last = this.#last;
    if (!last) return null;
    const state = { positionMs: filmTimeAt(last, now), rate: last.rate, playing: last.playing };
    return { state, caps: last.caps, track: last.track, held: this.held };
  }

  /** A new claim starts a new numbering. */
  reset(): void {
    this.#last = null;
    this.#unrepeated = null;
  }

  /**
   * An anchor that said something new (pause, seek, held, film), to be sent once more: if its
   * frame was lost, followers would otherwise wait for the keep-alive. Those that did get it
   * ignore the copy (same `rev`).
   */
  takeRepeat(): AnchorMessage | null {
    const again = this.#unrepeated;
    this.#unrepeated = null;
    return again;
  }

  /** The anchor to send now, or null while the last one still predicts the player. */
  next(observed: FilmAnchor, meta: AnchorMeta, term: number): AnchorMessage | null {
    const last = this.#last;
    const changedMeta =
      JSON.stringify(meta.caps) !== JSON.stringify(this.#caps) ||
      JSON.stringify(meta.track) !== JSON.stringify(last?.track ?? null) ||
      meta.held !== this.held;
    const reason = publishReason(last, observed);
    if (!reason && !changedMeta) return null;
    this.#caps = meta.caps;
    this.#last = {
      t: "anchor",
      term,
      rev: (last?.rev ?? -1) + 1,
      ...observed,
      jump: reason !== null && reason !== "drift" && reason !== "keep-alive",
      caps: meta.caps,
      track: meta.track,
      ...(meta.held ? { held: true } : {}),
    };
    this.#unrepeated = changedMeta || this.#last.jump ? this.#last : null;
    return this.#last;
  }
}
