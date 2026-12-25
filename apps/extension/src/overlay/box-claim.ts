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

export function openClaim(deps: ClaimDeps): { dispose(): void } {
  let port: ReturnType<typeof browser.runtime.connect> | null = null;
  let welcomed = false;
  let sent: boolean | null = null;
  let ended = false;
  const probe = () => {
    const video = deps.hasVideo();
    if (!port || !welcomed || video === sent) return;
    sent = video;
    port.postMessage({ type: "claim", video });
  };
  const timer = setInterval(probe, PROBE_EVERY_MS);
  const end = () => {
    if (ended) return;
    ended = true;
    clearInterval(timer);
    const was = port;
    port = null;
    was?.disconnect();
    deps.onEnd();
  };
  const onMessage = (raw: unknown) => {
    const message = fromBackgroundSchema.safeParse(raw);
    if (!message.success || message.data.type === "refused") return end();
    if (message.data.type === "owner") return deps.onOwner(message.data.yours);
    if (!welcomed) deps.onWelcome(message.data.page);
    welcomed = true;
    probe();
  };
  const connect = () => {
    try {
      port = browser.runtime.connect({ name: BOX_PORT });
    } catch {
      return end(); // the extension was reloaded or removed
    }
    port.onMessage.addListener(onMessage);
    // The worker stopped (it sleeps when idle): connect again and say everything again.
    port.onDisconnect.addListener(() => {
      if (ended) return;
      if (!welcomed) return end(); // never accepted: do not knock again
      port = null;
      sent = null;
      setTimeout(() => !ended && connect(), RECONNECT_MS);
    });
    port.postMessage(hello());
  };
  connect();
  return {
    dispose() {
      if (ended) return;
      ended = true;
      clearInterval(timer);
      port?.disconnect();
      port = null;
    },
  };
}
