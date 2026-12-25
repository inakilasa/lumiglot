// Service worker. It turns the extension on or off for one site (after the browser's per-site
// permission), finishes that job when the browser's prompt closed the popup, and answers the
// content script's dictionary and save requests. Nothing is injected anywhere else.
import { browser } from "wxt/browser";
import { defineBackground } from "wxt/utils/define-background";
import { acceptedFrame, watchBoxPorts } from "../background/box-ports";
import { watchCaptureEnds } from "../background/capture";
import { dropFramesWithoutPermission, finishPendingFrames } from "../background/frame-lifecycle";
import { answerFrameAdmin, frameDeps, pageTurnedOff } from "../background/frames-admin";
import { answerLinkFeed, answerLinkPage, watchLink } from "../background/link-runtime";
import { glosses, lookup, save } from "../background/lookup";
import { answerOwnFeature, answerPageOwn, watchOwnTabs } from "../background/own-messages";
import { type Access, type PageSender, pageAccess } from "../background/page-access";
import {
  dropSitesWithoutPermission,
  finishPending,
  type LifecycleDeps,
} from "../background/site-lifecycle";
import { backgroundMessageSchema, dataMessageSchema } from "../shared/messages";
import { createSerial } from "../shared/serial";
import { readSite } from "../shared/settings";
import { originPattern } from "../shared/sites";

const OVERLAY_FILE = "/overlay.js";
const scriptId = (origin: string) => `lumiglot:${origin}`;

function fromOwnPage(sender: PageSender): boolean {
  return sender.id === browser.runtime.id && !!sender.url?.startsWith(browser.runtime.getURL("/"));
}

/**
 * A script we injected: in the top frame of a site that is on, or in a frame allowed inside it whose
 * port was accepted (its ancestor chain holds no refused site, docs/adr/0014).
 */
async function fromAllowedPage(sender: PageSender): Promise<Access | null> {
  const access = await pageAccess(sender, browser.runtime.id, readSite);
  if (access?.frame && !acceptedFrame(access.tabId, access.frameId)) return null;
  return access;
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
    await pageTurnedOff(origin);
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
    if (fromOwnPage(sender))
      return (
        answerOwnPage(raw, respond) ||
        answerFrameAdmin(raw, respond) ||
        answerOwnFeature(raw, respond) ||
        answerLinkPage(raw, respond)
      );
    // Page scripts are checked first (sync cannot await): answer once the site is known to be on.
    fromAllowedPage(sender).then(
      (access) => {
        if (access) {
          if (!answerLinkFeed(raw, access, respond) && !answerPageOwn(raw, access, respond))
            answerPage(raw, respond);
        } else respond(undefined);
      },
      () => respond(undefined),
    );
    return true;
  });
  browser.permissions.onAdded.addListener((added) => {
    void finishPending(lifecycle, added.origins ?? []);
    void finishPendingFrames(frameDeps, added.origins ?? []);
  });
  browser.permissions.onRemoved.addListener((removed) => {
    // One after the other: both rewrite site records.
    void dropSitesWithoutPermission(lifecycle, removed.origins ?? []).then(() =>
      dropFramesWithoutPermission(frameDeps, removed.origins ?? []),
    );
  });
  void dropSitesWithoutPermission(lifecycle); // permissions removed while the worker slept
  void finishPending(lifecycle, []); // forget requests nobody answered
  void finishPendingFrames(frameDeps, []);
  watchBoxPorts();
  watchCaptureEnds();
  watchOwnTabs();
  watchLink();
});
