// The TV shows the subtitle mode chosen on the phone that follows it, when the server has the
// Lumiglot plugin (ADR-0021). Without the plugin nothing happens: the subtitles stay on the phone.
import type { JellyfinApi } from "./api";
import type { ScreenMode } from "./protocol";

/** Without the plugin the server refuses them all. */
const MOST_TRIES = 3;

export class ModeOnTv {
  #mode: ScreenMode | null = null;
  #wanted: ScreenMode | null = null;
  #playing = false;
  /** Told only once: the server remembers it, and a later choice on the TV itself is respected. */
  #told = false;
  #tries = 0;

  constructor(
    private readonly api: Pick<JellyfinApi, "screenMode">,
    private readonly sessionId: string,
  ) {}

  choose(mode: ScreenMode | null): void {
    if (mode === this.#mode) return;
    this.#mode = mode;
    void this.#tell();
  }

  /** At every look that finds the session playing something. */
  async playing(): Promise<void> {
    this.#playing = true;
    await this.#tell();
  }

  async #tell(): Promise<void> {
    const wanted = this.#mode;
    if (!wanted || !this.#playing) return;
    if (wanted !== this.#wanted) {
      this.#wanted = wanted;
      this.#told = false;
      this.#tries = 0;
    }
    if (this.#told || this.#tries >= MOST_TRIES) return;
    this.#told = true;
    this.#tries += 1;
    try {
      await this.api.screenMode(this.sessionId, wanted);
    } catch {
      // Again at the next look, unless something else was chosen meanwhile.
      if (this.#wanted === wanted) this.#told = false;
    }
  }
}
