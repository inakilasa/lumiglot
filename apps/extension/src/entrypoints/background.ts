// Service worker. Its one job: turn the extension on or off for one site, after the popup has
// obtained the browser's per-site permission. Nothing is injected anywhere else.
import { browser } from "wxt/browser";
import { defineBackground } from "wxt/utils/define-background";
import { backgroundMessageSchema } from "../shared/messages";
import { originPattern } from "../shared/sites";

const OVERLAY_FILE = "/overlay.js";
const scriptId = (origin: string) => `lumiglot:${origin}`;

function fromOwnPage(sender: { id?: string | undefined; url?: string | undefined }): boolean {
  return sender.id === browser.runtime.id && !!sender.url?.startsWith(browser.runtime.getURL("/"));
}

async function enable(origin: string, tabId: number): Promise<void> {
  const pattern = originPattern(origin);
  // The permission must already be there: the popup asked for it on the user's click.
  if (!(await browser.permissions.contains({ origins: [pattern] })))
    throw new Error("no-permission");
  const id = scriptId(origin);
  const known = await browser.scripting.getRegisteredContentScripts({ ids: [id] });
  if (known.length === 0) {
    await browser.scripting.registerContentScripts([
      {
        id,
        matches: [pattern],
        js: [OVERLAY_FILE],
        runAt: "document_idle",
        persistAcrossSessions: true,
      },
    ]);
  }
  await browser.scripting.executeScript({ target: { tabId }, files: [OVERLAY_FILE] });
}

async function disable(origin: string): Promise<void> {
  const id = scriptId(origin);
  const known = await browser.scripting.getRegisteredContentScripts({ ids: [id] });
  if (known.length > 0) await browser.scripting.unregisterContentScripts({ ids: [id] });
}

export default defineBackground(() => {
  browser.runtime.onMessage.addListener((raw, sender, respond) => {
    if (!fromOwnPage(sender)) return;
    const message = backgroundMessageSchema.safeParse(raw);
    if (!message.success) return;
    const work =
      message.data.type === "enable-site"
        ? enable(message.data.origin, message.data.tabId)
        : disable(message.data.origin);
    work.then(
      () => respond({ ok: true }),
      (error) => {
        console.error("enable/disable failed", error);
        respond({ ok: false });
      },
    );
    return true; // answer later
  });
});
