import type { PlaybackState } from "../device.js";
import type { Capabilities, CommandMessage, TrackRef } from "../protocol.js";

export const FULL_CAPS_FOR_TESTS: Capabilities = { play: true, pause: true, seek: true };

/** The real film on the source device, in true (simulation) time. */
export class SimPlayer {
  #positionMs = 0;
  #at = 0;
  #playing = false;
  rate = 1;
  /** The source is looking for the position again (anchors say so). */
  held = false;
  readonly track: TrackRef = { id: "track-1", title: "Sim film", lang: "en" };
  readonly applied: CommandMessage["kind"][] = [];

  position(now: number): number {
    return this.#playing ? this.#positionMs + this.rate * (now - this.#at) : this.#positionMs;
  }

  state(now: number): PlaybackState {
    return { positionMs: this.position(now), rate: this.rate, playing: this.#playing };
  }

  play(positionMs: number, now: number): void {
    this.#positionMs = positionMs;
    this.#at = now;
    this.#playing = true;
  }

  pause(now: number): void {
    this.#positionMs = this.position(now);
    this.#at = now;
    this.#playing = false;
  }

  seek(positionMs: number, now: number): void {
    this.#positionMs = positionMs;
    this.#at = now;
  }

  apply(command: CommandMessage, now: number): void {
    this.applied.push(command.kind);
    if (command.kind === "pause") this.pause(now);
    else if (command.kind === "play") this.play(this.position(now), now);
    else this.seek(command.positionMs ?? this.position(now), now);
  }
}
