// The background side of the shared tab (M8-T5a): the link host, which tab is shared (kept in
// `storage.session`, so a restarted worker shares it again), the badge on that tab, and the answers
// to the link page, the popup and the page script that holds the box.
import { webRandom } from "@lumiglot/link";
import { createRelayTransport } from "@lumiglot/link-relay";
import { browser } from "wxt/browser";
import { fromFeedSchema, type ToFeed } from "../link/feed-messages";
import { LinkHost } from "../link/link-host";
import { idbLinkStorage } from "../link/link-store";
import { LINK_CHANGED, type LinkStatus, linkPageMessageSchema } from "../link/page-messages";
import { translator } from "../shared/i18n";
import { createSerial } from "../shared/serial";
import { z } from "../shared/zod";
import { boxFrame, onOwnerChange } from "./box-ports";
import type { Access } from "./page-access";

const SHARE_KEY = "link:share";
/** Chrome 116+: a WebSocket message every 20 s keeps the service worker awake (Chrome docs). */
const KEEPALIVE_MS = 20_000;
const shareSchema = z.strictObject({
  tabId: z.number().int().nonnegative(),
  /** The site the tab showed when it was shared: another site in that tab ends the share. */
  page: z.string().min(1).max(300),
});

const storage = idbLinkStorage();
const serial = createSerial();
let refused: LinkStatus["refused"] = null;
let badgeTab: number | null = null;
/** The site of the shared tab, given by the popup at the user's press (from the tab it was opened on). */
let sharedPage: string | null = null;

const host = new LinkHost({
  createTransport: (onClosed) =>
    createRelayTransport({
      ...(__LINK_RELAY_URL__ ? { relayUrl: __LINK_RELAY_URL__ } : {}),
      keepaliveMs: KEEPALIVE_MS,
      onClosed,
    }),
  now: Date.now,
  random: webRandom,
  every: (ms, fn) => {
    const id = setInterval(fn, ms);
    return () => clearInterval(id);
  },
  toFeed,
  online: () => navigator.onLine,
  changed,
});

/** Only to the frame that holds the box of that tab; nothing while no frame holds it. */
function toFeed(tabId: number, message: ToFeed): void {
  const frameId = boxFrame(tabId);
  if (frameId === null) return;
  browser.tabs.sendMessage(tabId, message, { frameId }).catch(() => undefined);
}

function changed(): void {
  const tabId = host.tabId;
  if (badgeTab !== tabId) {
    const t = translator();
    if (badgeTab !== null) {
      void browser.action.setBadgeText({ tabId: badgeTab, text: "" }).catch(() => undefined);
      void browser.action.setTitle({ tabId: badgeTab, title: "Lumiglot" }).catch(() => undefined);
    }
    if (tabId !== null) {
      void browser.action.setBadgeText({ tabId, text: "⇄" }).catch(() => undefined);
      void browser.action.setTitle({ tabId, title: t("link.badgeTitle") }).catch(() => undefined);
    }
    badgeTab = tabId;
  }
  // Extension pages only (popup, link page): page scripts never receive runtime messages.
  void browser.runtime.sendMessage(LINK_CHANGED).catch(() => undefined);
}

async function share(tabId: number, page: string): Promise<void> {
  const link = await storage.read();
  refused = !link ? "not-paired" : boxFrame(tabId) === null ? "no-box" : null;
  if (!link || refused) return changed();
  sharedPage = page;
  await browser.storage.session.set({ [SHARE_KEY]: { tabId, page } });
  await host.share(link, tabId);
}

async function stopSharing(): Promise<void> {
  // host.stop() forgets the tab before its first await: no report counts as shared after this line.
  const stopped = host.stop();
  sharedPage = null;
  try {
    await stopped;
  } finally {
    await browser.storage.session.remove(SHARE_KEY);
  }
}

async function status(): Promise<LinkStatus> {
  const paired = (await storage.read()) !== null;
  const now = host.status();
  return {
    paired,
    phase: now.phase,
    tabId: now.tabId,
    refused,
    devices: now.devices.slice(0, 4).map((label) => label.slice(0, 40)),
    problem: now.problem,
  };
}

async function act(message: z.infer<typeof linkPageMessageSchema>): Promise<void> {
  switch (message.type) {
    case "link-share":
      return share(message.tabId, message.page);
    case "link-stop":
      refused = null;
      return stopSharing();
    case "link-paired": {
      // A new room: a tab shared with the old one moves to the new one.
      const tabId = host.tabId;
      await host.stop();
      const page = sharedPage;
      if (tabId !== null && page !== null) await share(tabId, page);
      return;
    }
    case "link-unlink":
      // The secret goes first: a share that fails to stop must not keep it.
      try {
        await storage.clear();
      } finally {
        await stopSharing();
        changed();
      }
      return;
    default:
      return;
  }
}

/** The popup and the link page (checked by the caller to be this extension's own pages). */
export function answerLinkPage(raw: unknown, respond: (reply: unknown) => void): boolean {
  const parsed = linkPageMessageSchema.safeParse(raw);
  if (!parsed.success) return false;
  serial(() => act(parsed.data).then(status)).then(respond, () => respond(undefined));
  return true;
}

/** The page script that holds the box of the shared tab: its player and its subtitles. */
export function answerLinkFeed(
  raw: unknown,
  access: Access,
  respond: (reply: unknown) => void,
): boolean {
  const parsed = fromFeedSchema.safeParse(raw);
  if (!parsed.success) return false;
  let mine = host.tabId === access.tabId && boxFrame(access.tabId) === access.frameId;
  if (mine && !samePage(access)) {
    mine = false;
    void serial(stopSharing);
  }
  const message = parsed.data;
  if (mine && message.type === "link-state") host.onState(access.tabId, message);
  if (mine && message.type === "link-track") void host.onTrack(access.tabId, message);
  respond({ on: mine });
  return true;
}

/** The share belongs to the site the user shared: a page of another site in that tab ends it. */
function samePage(access: Access): boolean {
  return sharedPage !== null && sharedPage === access.page;
}

/** After a worker restart: share the same tab again, if it is still there and still paired. */
async function restore(): Promise<void> {
  const saved = shareSchema.safeParse((await browser.storage.session.get(SHARE_KEY))[SHARE_KEY]);
  if (!saved.success) return;
  const link = await storage.read();
  const tab = await browser.tabs.get(saved.data.tabId).catch(() => null);
  if (!link || !tab) return void browser.storage.session.remove(SHARE_KEY);
  sharedPage = saved.data.page;
  await host.share(link, saved.data.tabId);
}

export function watchLink(): void {
  void serial(restore).catch(() => undefined);
  browser.tabs.onRemoved.addListener((tabId) => {
    if (tabId === host.tabId) void serial(stopSharing);
  });
  // The box moved to another frame, or came back after a worker restart: that frame feeds now.
  onOwnerChange((tabId) => {
    if (tabId === host.tabId) toFeed(tabId, { type: "link-share", on: true });
  });
}
