// Ties one video to its lines: asks the server which film it is and what to show, and draws the
// line for the video's own time.
import { lineNow, moveFilm } from "../shared/lines";
import {
  type Film,
  filmSchema,
  MODES,
  type Mode,
  type Screen,
  screensSchema,
  wordListSchema,
} from "../shared/schemas";
import type { Server } from "../shared/server";
import {
  speakers,
  type Translation,
  translationCards,
  translationsOf,
} from "../shared/translation-cards";
import { cardsNow, type WordCard, wordCards } from "../shared/word-cards";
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
  return MODES.find((mode) => mode === stored) ?? "off";
};

export class FilmFollower {
  screen: Screen | null = null;
  film: Film | null = null;
  private video: HTMLVideoElement | null = null;
  private timers: number[] = [];
  private known: ReadonlySet<string> = new Set();
  /** As it came: its times do not count the film's own adjustment. */
  private loaded: Film | null = null;
  private wantedFilm = "";
  private cards: readonly WordCard[] = [];
  private translations: readonly Translation[] = [];
  private cardsFor: [Film | null, ReadonlySet<string>] = [null, new Set()];
  private placed: Film | null = null;
  private placedAt = 0;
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
    this.loaded = null;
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
      if (this.mode !== "off") this.loadFilm(screen);
      this.placeFilm(screen.offsetMs);
    } catch {
      // The server may be busy or away: the last known state stays and the next look tries again.
    } finally {
      this.polling = false;
    }
  }

  private placeFilm(offsetMs: number): void {
    if (this.loaded === this.placed && offsetMs === this.placedAt) return;
    this.placed = this.loaded;
    this.placedAt = offsetMs;
    this.film = this.loaded && moveFilm(this.loaded, offsetMs);
  }

  private loadFilm({ itemId, edition }: Screen): void {
    const wanted = `${itemId} ${edition}`;
    if (wanted === this.wantedFilm && (this.loaded || Date.now() < this.retryAt)) return;
    this.wantedFilm = wanted;
    this.loaded = null;
    this.retryAt = Date.now() + PREPARE_MS;
    this.server.get(`Lumiglot/Films/${itemId}`, filmSchema, PREPARE_MS).then(
      (film) => {
        if (wanted === this.wantedFilm) this.loaded = film;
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

  /** Worked out again only for another film, other times or other known words. */
  private cardsAt(film: Film, ms: number): WordCard[] {
    if (this.cardsFor[0] !== film || this.cardsFor[1] !== this.known) {
      this.cardsFor = [film, this.known];
      this.cards = wordCards(film.lines, this.known);
      this.translations = translationCards(film.lines, translationsOf(film.lines));
    }
    return cardsNow(this.cards, ms);
  }

  private translationsAt(ms: number): string[] {
    return cardsNow(this.translations, ms).map((card) => speakers(card.text).join("\n"));
  }

  private draw(): void {
    if (!this.video) return;
    const { mode, film, screen } = this;
    const ms = this.video.currentTime * 1000 + this.offsetMs;
    this.layer.show({
      mode: film ? mode : "off",
      line: film && mode !== "off" ? lineNow(film.lines, ms) : null,
      cards: film && (mode === "dual" || mode === "words") ? this.cardsAt(film, ms) : [],
      // After the cards, which work them out for this film.
      translations: film && mode === "dual" ? this.translationsAt(ms) : [],
      known: this.known,
      word: screen?.word ?? null,
      meaning: screen?.meaning ?? null,
    });
  }
}
