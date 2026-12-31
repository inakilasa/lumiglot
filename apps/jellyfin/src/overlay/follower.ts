// Ties one video to its lines: asks the server which film it is and what to show, and draws the
// line for the video's own time.
import { lineNow } from "../shared/lines";
import {
  type Film,
  filmSchema,
  type Mode,
  type Screen,
  screensSchema,
  wordListSchema,
} from "../shared/schemas";
import type { Server } from "../shared/server";
import type { Layer } from "./layer";

const POLL_MS = 1_000;
const DRAW_MS = 100;
const PREPARE_MS = 180_000;
const RETRY_MS = 30_000;
/** After a skip the server believes the old position until the player reports again. */
const REPORT_MS = 15_000;
/** A video whose clock starts at the middle of the film (some conversions): seen this many times. */
const OFFSET_SEEN = 3;
const OFFSET_MIN_MS = 5_000;
const MODE_KEY = "lumiglot.mode";

const rememberedMode = (): Mode => {
  const stored = localStorage.getItem(MODE_KEY);
  return stored === "dual" || stored === "words" ? stored : "off";
};

export class FilmFollower {
  screen: Screen | null = null;
  film: Film | null = null;
  private video: HTMLVideoElement | null = null;
  private timers: number[] = [];
  private known: ReadonlySet<string> = new Set();
  private wantedFilm = "";
  private retryAt = 0;
  private offsetMs = 0;
  private offsetSeen = 0;
  private polling = false;
  private skippedAt = 0;
  private readonly onSkip = () => {
    this.skippedAt = Date.now();
    this.offsetSeen = 0;
  };

  constructor(
    private readonly server: Server,
    private readonly layer: Layer,
  ) {}

  get mode(): Mode {
    return this.screen?.mode ?? rememberedMode();
  }

  start(video: HTMLVideoElement): void {
    this.stop();
    this.video = video;
    video.addEventListener("seeking", this.onSkip);
    this.timers = [
      window.setInterval(() => void this.poll(), POLL_MS),
      window.setInterval(() => this.draw(), DRAW_MS),
    ];
    this.server.get("Lumiglot/Words", wordListSchema).then(
      (words) => {
        this.known = new Set(words.known);
      },
      () => undefined,
    );
    void this.poll();
  }

  stop(): void {
    for (const timer of this.timers) window.clearInterval(timer);
    this.timers = [];
    this.video?.removeEventListener("seeking", this.onSkip);
    this.video = null;
    this.screen = null;
    this.film = null;
    this.wantedFilm = "";
    this.offsetMs = 0;
    this.layer.clear();
  }

  async setMode(mode: Mode): Promise<void> {
    localStorage.setItem(MODE_KEY, mode);
    if (!this.screen) return;
    this.screen = { ...this.screen, mode };
    await this.server.send(`Lumiglot/Screens/${this.screen.id}/View`, { mode });
  }

  private async poll(): Promise<void> {
    if (this.polling) return;
    this.polling = true;
    const video = this.video;
    try {
      const [screen] = await this.server.get("Lumiglot/Screens?layer=true", screensSchema);
      if (video !== this.video) return;
      this.screen = screen ?? null;
      if (!screen) return;
      this.checkOffset(screen);
      if (screen.mode) localStorage.setItem(MODE_KEY, screen.mode);
      else if (rememberedMode() !== "off") await this.setMode(rememberedMode());
      if (this.mode !== "off") this.loadFilm(screen.itemId);
    } catch {
      // The server may be busy or away: the last known state stays and the next look tries again.
    } finally {
      this.polling = false;
    }
  }

  private loadFilm(itemId: string): void {
    if (itemId === this.wantedFilm && (this.film || Date.now() < this.retryAt)) return;
    this.wantedFilm = itemId;
    this.film = null;
    this.retryAt = Date.now() + PREPARE_MS;
    this.server.get(`Lumiglot/Films/${itemId}`, filmSchema, PREPARE_MS).then(
      (film) => {
        if (itemId === this.wantedFilm) this.film = film;
      },
      () => {
        this.retryAt = Date.now() + RETRY_MS;
      },
    );
  }

  private checkOffset(screen: Screen): void {
    if (!this.video || Date.now() - this.skippedAt < REPORT_MS) return;
    const difference = screen.positionMs - this.video.currentTime * 1000;
    const isOff = Math.abs(difference - this.offsetMs) > OFFSET_MIN_MS;
    this.offsetSeen = isOff ? this.offsetSeen + 1 : 0;
    if (this.offsetSeen < OFFSET_SEEN) return;
    this.offsetSeen = 0;
    this.offsetMs = Math.abs(difference) < OFFSET_MIN_MS ? 0 : difference;
  }

  private draw(): void {
    if (!this.video) return;
    const { mode, film, screen } = this;
    const ms = this.video.currentTime * 1000 + this.offsetMs;
    this.layer.show({
      mode: film ? mode : "off",
      line: film && mode !== "off" ? lineNow(film.lines, ms) : null,
      known: this.known,
      word: screen?.word ?? null,
      meaning: screen?.meaning ?? null,
    });
  }
}
