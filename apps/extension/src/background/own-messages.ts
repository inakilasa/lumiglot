// The background's part of the own-file and listening features (M8-T4): messages from the extension's
// own pages (the popup, the subtitle page, the offscreen document) and from page scripts.
import { browser } from "wxt/browser";
import { ownPageMessageSchema, pageRequestSchema, type ToPage } from "../shared/audio-messages";
import { boxFrame } from "./box-ports";
import { isListening, onCaptureReport, startListening, stopListening } from "./capture";
import { clearOwn, readOwn, storeOwn, storeOwnMap } from "./own-store";
import type { Access } from "./page-access";

const tellPage = (tabId: number, message: ToPage) =>
  browser.tabs.sendMessage(tabId, message).catch(() => undefined);

/** From the extension's own pages. false = not one of ours. */
export function answerOwnFeature(raw: unknown, respond: (reply: unknown) => void): boolean {
  if (onCaptureReport(raw)) return false; // the offscreen document needs no answer
  const parsed = ownPageMessageSchema.safeParse(raw);
  if (!parsed.success) return false;
  const message = parsed.data;
  const work = (async () => {
    switch (message.type) {
      case "own-set": {
        const ok = await storeOwn(message.tabId, message.name, message.cues);
        if (ok) await tellPage(message.tabId, { type: "own-changed" });
        return { ok };
      }
      case "own-clear":
        if (isListening(message.tabId))
          await stopListening({ type: "listen-ended", reason: "stopped" });
        await clearOwn(message.tabId);
        await tellPage(message.tabId, { type: "own-changed" });
        return { ok: true };
      case "listen-start":
        return startListening(message.tabId);
      case "listen-stop":
        if (isListening(message.tabId))
          await stopListening({ type: "listen-ended", reason: "stopped" });
        return { ok: true };
    }
  })();
  work.then(respond, () => respond({ ok: false }));
  return true;
}

/** From a page script on a site that is on (checked by the caller). false = not one of these. */
export function answerPageOwn(
  raw: unknown,
  access: Access,
  respond: (reply: unknown) => void,
): boolean {
  const parsed = pageRequestSchema.safeParse(raw);
  if (!parsed.success) return false;
  const { tabId, pageUrl } = access;
  // Only the frame holding the box speaks for the tab (one box, docs/adr/0014).
  if (boxFrame(tabId) !== access.frameId) {
    respond(undefined);
    return true;
  }
  const message = parsed.data;
  const work = (async () => {
    if (message.type === "own-get") return { record: await readOwn(tabId, pageUrl) };
    if (message.type === "own-map") {
      await storeOwnMap(tabId, pageUrl, message.map, message.lastLock);
      return { ok: true };
    }
    if (isListening(tabId)) await stopListening({ type: "listen-ended", reason: message.reason });
    return { ok: true };
  })();
  work.then(respond, () => respond(undefined));
  return true;
}

export function watchOwnTabs(): void {
  browser.tabs.onRemoved.addListener((tabId) => void clearOwn(tabId));
}
