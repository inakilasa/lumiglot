// The TV shows the subtitle mode chosen on the phone that follows it, when the server has the
// Lumiglot plugin (ADR-0021). Without the plugin nothing happens: the subtitles stay on the phone.
import type { JellyfinApi } from "./api";
import type { ScreenMode } from "./protocol";

/** For each film and choice: without the plugin the server refuses them all. */
const MOST_TRIES = 3;

export class ModeOnTv {
  #mode: ScreenMode | null = null;
  #item: string | null = null;
  #wanted = "";
  /** Told only once, so a choice made later on the TV itself is respected. */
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

  /** The film the session plays, at every look. */
  async playing(itemId: string): Promise<void> {
    this.#item = itemId;
    await this.#tell();
  }

  async #tell(): Promise<void> {
    if (!this.#mode || !this.#item) return;
    const wanted = `${this.#item} ${this.#mode}`;
    if (wanted !== this.#wanted) {
      this.#wanted = wanted;
      this.#told = false;
      this.#tries = 0;
    }
    if (this.#told || this.#tries >= MOST_TRIES) return;
    this.#told = true;
    this.#tries += 1;
    try {
      await this.api.screenMode(this.sessionId, this.#mode);
    } catch {
      // Again at the next look, unless something else was chosen meanwhile.
      if (this.#wanted === wanted) this.#told = false;
    }
  }
}
