// A TV app that behaves like Jellyfin's for Android TV and Fire TV: asked to open a film, it picks
// the subtitles itself (the first ones in the language used last) and ignores the ones asked for.
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
import { Client, until } from "./smoke-client.ts";

const REPORT_MS = 1_000;
const TICKS_PER_SECOND = 10_000_000;
const reports = (count: number) => wait(count * REPORT_MS);

interface Message {
  MessageType: string;
  Data?: { Name?: string; PlayCommand?: string; Arguments?: Record<string, string> };
}
interface Stream {
  Type: string;
  Index: number;
  Title?: string;
}

class FakeTv {
  subtitle = -1;
  /** Hears the orders and does nothing. */
  deaf = false;
  /** Indexes of the subtitles this app was told to show. */
  readonly orders: number[] = [];
  #second = 0;
  #play = 0;
  #timer: NodeJS.Timeout | undefined;
  #socket: WebSocket | undefined;
  readonly #client: Client;
  readonly #film: string;
  constructor(client: Client, film: string) {
    this.#client = client;
    this.#film = film;
  }

  async connect(): Promise<void> {
    await this.#client.ok("POST", "Sessions/Capabilities/Full", {
      PlayableMediaTypes: ["Video"],
      SupportedCommands: ["SetSubtitleStreamIndex"],
      SupportsMediaControl: true,
    });
    const { base, token, app } = this.#client;
    const query = new URLSearchParams({ ApiKey: token, api_key: token, deviceId: app });
    const socket = new WebSocket(`${base.replace("http", "ws")}/socket?${query}`);
    this.#socket = socket;
    socket.addEventListener("message", ({ data }) => void this.#hear(JSON.parse(String(data))));
    await new Promise((resolve, reject) => {
      socket.addEventListener("open", resolve);
      socket.addEventListener("error", reject);
    });
  }

  async start(): Promise<void> {
    clearInterval(this.#timer);
    const item = await this.#client.ok("GET", `Items/${this.#film}`);
    const ours = item.MediaStreams.filter(
      ({ Type, Title }: Stream) => Type === "Subtitle" && Title?.includes("Lumiglot"),
    );
    this.subtitle = ours[0]?.Index ?? -1;
    this.#play++;
    await this.#report("");
    this.#timer = setInterval(() => void this.#report("/Progress"), REPORT_MS);
  }

  async stop(): Promise<void> {
    clearInterval(this.#timer);
    await this.#report("/Stopped");
  }

  close(): void {
    clearInterval(this.#timer);
    this.#socket?.close();
  }

  async #hear({ MessageType, Data }: Message): Promise<void> {
    if (MessageType === "Play" && Data?.PlayCommand === "PlayNow") {
      await this.stop();
      await this.start();
    }
    if (MessageType === "GeneralCommand" && Data?.Name === "SetSubtitleStreamIndex") {
      const index = Number(Data.Arguments?.Index);
      this.orders.push(index);
      if (!this.deaf) this.subtitle = index;
    }
  }

  async #report(step: string): Promise<void> {
    await this.#client.ok("POST", `Sessions/Playing${step}`, {
      ItemId: this.#film,
      MediaSourceId: this.#film,
      PlaySessionId: `play${this.#play}`,
      SubtitleStreamIndex: this.subtitle,
      PositionTicks: this.#second++ * TICKS_PER_SECOND,
      CanSeek: true,
      IsPaused: false,
    });
  }
}

/** The TV shows what was chosen on the phone, now and the next time it opens a film. */
export async function checkTv(admin: Client, film: string): Promise<void> {
  const tracks = await admin.ok("POST", `Lumiglot/Films/${film}/Tracks`, {});
  const tv = new FakeTv(await new Client(admin.base, "tv").signIn("ana"), film);
  const shows = (what: string, index: number) =>
    until(`the TV shows ${what} (${index}), not ${tv.subtitle}, after ${tv.orders}`, async () =>
      tv.subtitle === index ? true : undefined,
    );
  try {
    await tv.connect();
    await tv.start();
    assert.equal(tv.subtitle, tracks.dual, "the first one of ours is the one in two languages");
    const screen = await until("the TV on the phone", async () => {
      const [found] = await admin.ok("GET", "Lumiglot/Screens");
      return found;
    });
    const choose = (mode: string, follow = false) =>
      admin.ok("POST", `Lumiglot/Screens/${screen.id}/View`, { mode, follow });

    const told = (index: number) =>
      until(`the server knows the TV shows ${index}`, async () => {
        const [found] = await admin.ok("GET", "Lumiglot/Screens");
        return found.subtitle === index ? true : undefined;
      });
    await choose("words");
    await shows("hard words", tracks.words);
    const play = `playCommand=PlayNow&itemIds=${film}&subtitleStreamIndex=${tracks.words}`;
    await admin.ok("POST", `Sessions/${screen.id}/Playing?${play}`);
    await shows("two languages when opened again", tracks.dual);
    await shows("hard words when opened again", tracks.words);

    // Chosen with the TV's own remote: it stays, and it is what the next film starts with.
    await told(tracks.words);
    await reports(4);
    const orders = tv.orders.length;
    tv.subtitle = tracks.original;
    await reports(4);
    assert.deepEqual([tv.subtitle, tv.orders.length], [tracks.original, orders]);

    // Two choices in a row: the last one counts.
    await choose("dual");
    await choose("words");
    await shows("the last choice", tracks.words);
    await reports(4);
    assert.equal(tv.subtitle, tracks.words);

    // A TV that does not obey is left alone in the end, and the choice is not lost.
    tv.deaf = true;
    tv.subtitle = tracks.dual;
    await told(tracks.dual);
    const before = tv.orders.length;
    await choose("words");
    await reports(24);
    assert.equal(tv.orders.length - before, 4);
    tv.deaf = false;
    await tv.stop();
    await reports(3);
    await tv.start();
    await shows("hard words in the next film", tracks.words);

    // The app follows a TV: it changes our subtitles for others of ours, and never turns them on.
    await choose("words", true);
    await shows("hard words for the app", tracks.words);
    await choose("off");
    await shows("nothing", -1);
    await told(-1);
    await choose("dual", true);
    await reports(4);
    assert.equal(tv.subtitle, -1);
    await tv.stop();
  } finally {
    tv.close();
  }
}
