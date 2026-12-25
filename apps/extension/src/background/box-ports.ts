// Every running page script (top page and allowed frames) holds one port to the background
// (docs/adr/0014). The port says who it is (checked from the browser's own sender data, never from
// the page), whether its frame has a video, and is told whether the box is its own. A frame that is
// removed or navigates closes its port by itself: its claim goes, and the box moves.
import { type Browser, browser } from "wxt/browser";
import { allowedFrames, BOX_PORT } from "../shared/frames";
import { readSite } from "../shared/settings";
import { z } from "../shared/zod";
import { BoxOwners } from "./box-owner";
import { ancestorsOk, frameHelloSchema, pageAccess } from "./page-access";

export { BOX_PORT };

const fromPageSchema = z.discriminatedUnion("type", [
  frameHelloSchema,
  z.object({ type: z.literal("claim"), video: z.boolean() }),
]);

type Port = Browser.runtime.Port;
const ports = new Map<string, Port>();
const portKey = (tabId: number, frameId: number) => `${tabId}:${frameId}`;
const changeListeners = new Set<(tabId: number, before: number | null) => void>();

export const owners = new BoxOwners(
  (tabId, frameId, yours) => {
    try {
      ports.get(portKey(tabId, frameId))?.postMessage({ type: "owner", yours });
    } catch {
      // The port closed meanwhile: its leave() follows.
    }
  },
  (tabId, before) => {
    for (const listener of changeListeners) listener(tabId, before);
  },
);

/** Called when a tab's box moves to another frame or goes away (listening must stop then). */
export function onOwnerChange(listener: (tabId: number, before: number | null) => void): void {
  changeListeners.add(listener);
}

/** A frame whose port the background accepted (its ancestor chain was checked): only those talk. */
export const acceptedFrame = (tabId: number, frameId: number): boolean =>
  ports.has(portKey(tabId, frameId));

/** The frame holding the box in this tab (0 = the top page). */
export const boxFrame = (tabId: number): number | null => owners.owner(tabId);

function refuse(port: Port): void {
  try {
    port.postMessage({ type: "refused" });
  } catch {
    // already closed
  }
  port.disconnect();
}

async function welcome(
  port: Port,
  raw: unknown,
): Promise<{ tabId: number; frameId: number } | null> {
  const hello = frameHelloSchema.safeParse(raw);
  const access = await pageAccess(port.sender ?? {}, browser.runtime.id, readSite);
  if (!hello.success || !access) return null;
  const allowed = allowedFrames(await readSite(access.page));
  if (access.frame !== null && !ancestorsOk(hello.data, access.page, allowed)) return null;
  port.postMessage({ type: "welcome", page: access.page });
  return { tabId: access.tabId, frameId: access.frameId };
}

function accept(port: Port): void {
  let who: { tabId: number; frameId: number } | null = null;
  let checking: Promise<void> | null = null;
  port.onMessage.addListener((raw: unknown) => {
    const message = fromPageSchema.safeParse(raw);
    if (!message.success) return refuse(port);
    if (message.data.type === "frame-hello") {
      if (checking) return refuse(port); // one hello per port
      checking = welcome(port, message.data).then(
        (found) => {
          if (!found) return refuse(port);
          who = found;
          owners.rejoin(found.tabId, found.frameId);
          ports.set(portKey(found.tabId, found.frameId), port);
        },
        () => refuse(port),
      );
      return;
    }
    const claim = message.data.video;
    void checking?.then(() => {
      if (who) owners.claim(who.tabId, who.frameId, claim);
    });
  });
  port.onDisconnect.addListener(() => {
    if (!who) return;
    if (ports.get(portKey(who.tabId, who.frameId)) === port) {
      ports.delete(portKey(who.tabId, who.frameId));
      owners.leave(who.tabId, who.frameId);
    }
  });
}

export function watchBoxPorts(): void {
  browser.runtime.onConnect.addListener((port) => {
    if (port.name === BOX_PORT && port.sender?.id === browser.runtime.id) accept(port);
  });
  browser.tabs.onRemoved.addListener((tabId) => owners.forget(tabId));
}
