// Service worker. It turns the extension on or off for one site (after the browser's per-site
// permission), finishes that job when the browser's prompt closed the popup, and answers the
// content script's dictionary and save requests. Nothing is injected anywhere else.
import { browser } from "wxt/browser";
import { defineBackground } from "wxt/utils/define-background";
import { watchCaptureEnds } from "../background/capture";
import { glosses, lookup, save } from "../background/lookup";
import { answerOwnFeature, answerPageOwn, watchOwnTabs } from "../background/own-messages";
import {
  dropSitesWithoutPermission,
  finishPending,
  type LifecycleDeps,
} from "../background/site-lifecycle";
import { backgroundMessageSchema, dataMessageSchema } from "../shared/messages";
import { createSerial } from "../shared/serial";
import { readSite } from "../shared/settings";
import { originPattern, siteOrigin } from "../shared/sites";

const OVERLAY_FILE = "/overlay.js";
const scriptId = (origin: string) => `lumiglot:${origin}`;
type Sender = { id?: string | undefined; url?: string | undefined; tab?: unknown };

function fromOwnPage(sender: Sender): boolean {
  return sender.id === browser.runtime.id && !!sender.url?.startsWith(browser.runtime.getURL("/"));
}

/** A script we injected in a page of a site that is on: the only other sender we answer. */
async function fromEnabledSitePage(sender: Sender): Promise<boolean> {
  if (sender.id !== browser.runtime.id || sender.tab === undefined) return false;
  const origin = siteOrigin(sender.url);
  return origin !== null && (await readSite(origin)).enabled;
}

// Turning on and off one at a time: the popup and the permission event can both ask for the same site.
const serial = createSerial();

function enable(origin: string, tabId: number): Promise<void> {
  return serial(async () => {
    const pattern = originPattern(origin);
    // The permission must already be there: the user answered the browser's prompt.
    if (!(await browser.permissions.contains({ origins: [pattern] }))) {
      throw new Error("no-permission");
    }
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
    // The tab may be gone by now: the registered script then starts on the site's next page load.
    await browser.scripting
      .executeScript({ target: { tabId }, files: [OVERLAY_FILE] })
      .catch(() => undefined);
  });
}

function disable(origin: string): Promise<void> {
  return serial(async () => {
    const id = scriptId(origin);
    const known = await browser.scripting.getRegisteredContentScripts({ ids: [id] });
    if (known.length > 0) await browser.scripting.unregisterContentScripts({ ids: [id] });
  });
}

const lifecycle: LifecycleDeps = {
  now: () => Date.now(),
  all: () => browser.storage.local.get(null),
  set: (items) => browser.storage.local.set(items),
  remove: (keys) => browser.storage.local.remove(keys),
  hasPermission: (pattern) => browser.permissions.contains({ origins: [pattern] }),
  enable,
  disable,
};

function answerOwnPage(raw: unknown, respond: (reply: { ok: boolean }) => void): boolean {
  const message = backgroundMessageSchema.safeParse(raw);
  if (!message.success) return false;
  const work =
    message.data.type === "enable-site"
      ? enable(message.data.origin, message.data.tabId)
      : disable(message.data.origin);
  work.then(
    () => respond({ ok: true }),
    () => respond({ ok: false }),
  );
  return true; // answer later
}

function answerPage(raw: unknown, respond: (reply: unknown) => void): boolean {
  const message = dataMessageSchema.safeParse(raw);
  if (!message.success) {
    respond(undefined);
    return true;
  }
  const work =
    message.data.type === "lookup"
      ? lookup(message.data)
      : message.data.type === "glosses"
        ? glosses(message.data)
        : save(message.data);
  work.then(respond, () => respond(undefined));
  return true;
}

export default defineBackground(() => {
  browser.runtime.onMessage.addListener((raw, sender, respond) => {
    if (fromOwnPage(sender)) return answerOwnPage(raw, respond) || answerOwnFeature(raw, respond);
    // Page scripts are checked first (sync cannot await): answer once the site is known to be on.
    fromEnabledSitePage(sender).then(
      (ok) => {
        if (ok) {
          if (!answerPageOwn(raw, sender, respond)) answerPage(raw, respond);
        } else respond(undefined);
      },
      () => respond(undefined),
    );
    return true;
  });
  browser.permissions.onAdded.addListener((added) => {
    void finishPending(lifecycle, added.origins ?? []);
  });
  browser.permissions.onRemoved.addListener((removed) => {
    void dropSitesWithoutPermission(lifecycle, removed.origins ?? []);
  });
  void dropSitesWithoutPermission(lifecycle); // permissions removed while the worker slept
  void finishPending(lifecycle, []); // forget requests nobody answered
  watchCaptureEnds();
  watchOwnTabs();
});
