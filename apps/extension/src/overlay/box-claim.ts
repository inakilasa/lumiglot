// The page script's side of "one box per tab" (docs/adr/0014). It holds a port to the background,
// says where it sits (from its own `location`, which the page cannot change), then whether its
// frame has a film-sized video, and hears whether the box is its own. Nothing here comes from or
// goes to the page: no window.postMessage, no DOM events.
import { browser } from "wxt/browser";
import { BOX_PORT } from "../shared/frames";
import { z } from "../shared/zod";

const PROBE_EVERY_MS = 1_000;
const RECONNECT_MS = 200;

const fromBackgroundSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("welcome"), page: z.string().max(300) }),
  z.object({ type: z.literal("owner"), yours: z.boolean() }),
  z.object({ type: z.literal("refused") }),
]);

export interface ClaimDeps {
  hasVideo(): boolean;
  /** The background accepted this script: `page` is the tab's page site. */
  onWelcome(page: string): void;
  onOwner(yours: boolean): void;
  /** Refused, or the extension went away: stop everything. */
  onEnd(): void;
}

function hello() {
  const list = location.ancestorOrigins;
  return {
    type: "frame-hello",
    ancestors: list ? Array.from(list) : null,
    direct: window.parent === window.top,
  };
}

class BoxClaim {
  private port: ReturnType<typeof browser.runtime.connect> | null = null;
  private welcomed = false;
  private sent: boolean | null = null;
  private ended = false;
  private reconnect: ReturnType<typeof setTimeout> | undefined;
  private readonly timer = setInterval(() => this.probe(), PROBE_EVERY_MS);

  constructor(private readonly deps: ClaimDeps) {
    this.connect();
  }

  private probe(): void {
    const video = this.deps.hasVideo();
    if (!this.port || !this.welcomed || video === this.sent) return;
    this.sent = video;
    this.port.postMessage({ type: "claim", video });
  }

  private readonly onMessage = (raw: unknown) => {
    const message = fromBackgroundSchema.safeParse(raw);
    if (!message.success || message.data.type === "refused") return this.end();
    if (message.data.type === "owner") return this.deps.onOwner(message.data.yours);
    if (!this.welcomed) this.deps.onWelcome(message.data.page);
    this.welcomed = true;
    this.probe();
  };

  private connect(): void {
    try {
      this.port = browser.runtime.connect({ name: BOX_PORT });
    } catch {
      this.end(); // the extension was reloaded or removed
      return;
    }
    this.port.onMessage.addListener(this.onMessage);
    // The worker stopped (it sleeps when idle): connect again and say everything again.
    this.port.onDisconnect.addListener(() => {
      if (this.ended) return;
      if (!this.welcomed) return this.end(); // never accepted: do not knock again
      this.port = null;
      this.sent = null;
      this.reconnect = setTimeout(() => !this.ended && this.connect(), RECONNECT_MS);
    });
    this.port.postMessage(hello());
  }

  /** Refused, or the extension went away: tell the page script to stop. */
  private end(): void {
    if (this.ended) return;
    this.dispose();
    this.deps.onEnd();
  }

  dispose(): void {
    if (this.ended) return;
    this.ended = true;
    clearInterval(this.timer);
    clearTimeout(this.reconnect);
    const port = this.port;
    this.port = null;
    port?.disconnect();
  }
}

export function openClaim(deps: ClaimDeps): { dispose(): void } {
  return new BoxClaim(deps);
}
