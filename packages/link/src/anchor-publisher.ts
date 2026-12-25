import { type FilmAnchor, filmTimeAt, type PlaybackState, publishReason } from "./film-clock.js";
import {
  type AnchorMessage,
  type Capabilities,
  NO_CAPABILITIES,
  type TrackRef,
} from "./protocol.js";

/** After the first anchor of a claim: further copies at these delays (a few seconds in all). */
const FIRST_REPEATS_MS = [1_500, 3_500, 7_000];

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
  /** Local times (ms) at which the first anchor of a claim is sent once more. */
  #firstRepeatsAt: number[] = [];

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
    this.#firstRepeatsAt = [];
  }

  /**
   * An anchor that said something new (pause, seek, held, film), to be sent once more: if its
   * frame was lost, followers would otherwise wait for the keep-alive. Those that did get it
   * ignore the copy (same `rev`).
   */
  takeRepeat(now: number): AnchorMessage | null {
    const again = this.#unrepeated;
    this.#unrepeated = null;
    if (again) return again;
    // The first anchor of a claim is what gives followers a film time at all: a few more
    // copies, ever further apart and then never again (the keep-alive takes over).
    const due = this.#firstRepeatsAt[0];
    if (due === undefined || now < due || this.#last?.rev !== 0) return null;
    this.#firstRepeatsAt.shift();
    return this.#last;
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
    this.#firstRepeatsAt = this.#last.rev === 0 ? FIRST_REPEATS_MS.map((d) => observed.at + d) : [];
    return this.#last;
  }
}
