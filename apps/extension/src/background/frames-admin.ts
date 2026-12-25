// The browser side of frames allowed inside a page (docs/adr/0014): the frame script registration,
// the census of a tab's frames, giving back a permission nobody needs, and the popup's requests.
import { browser } from "wxt/browser";
import { allowedFrames, patternInUse, withoutFrame } from "../shared/frames";
import { type FrameAdmin, type FramesReply, frameAdminSchema } from "../shared/messages";
import { parseSite, readSite, siteKey, updateSite } from "../shared/settings";
import { originPattern } from "../shared/sites";
import { boxFrame } from "./box-ports";
import { censusFrame, readCensus, type SeenFrame } from "./frame-census";
import { type FrameDeps, unregisterUnused } from "./frame-lifecycle";
import { frameSites, framesForListening } from "./frame-verdict";

const OVERLAY_FILE = "/overlay.js";
const frameScriptId = (frame: string) => `lumiglot-frames:${frame}`;

/** In every frame of that site (top pages too: the script itself stops where it is not allowed). */
async function enableFrame(frame: string, tabId: number): Promise<void> {
  const pattern = originPattern(frame);
  if (!(await browser.permissions.contains({ origins: [pattern] })))
    throw new Error("no-permission");
  const id = frameScriptId(frame);
  const known = await browser.scripting.getRegisteredContentScripts({ ids: [id] });
  if (known.length === 0) {
    await browser.scripting.registerContentScripts([
      {
        id,
        matches: [pattern],
        js: [OVERLAY_FILE],
        allFrames: true,
        runAt: "document_idle",
        persistAcrossSessions: true,
      },
    ]);
  }
  await browser.scripting
    .executeScript({ target: { tabId, allFrames: true }, files: [OVERLAY_FILE] })
    .catch(() => undefined);
}

async function disableFrame(frame: string): Promise<void> {
  const id = frameScriptId(frame);
  const known = await browser.scripting.getRegisteredContentScripts({ ids: [id] });
  if (known.length > 0) await browser.scripting.unregisterContentScripts({ ids: [id] });
}

export const frameDeps: FrameDeps = {
  now: () => Date.now(),
  all: () => browser.storage.local.get(null),
  set: (items) => browser.storage.local.set(items),
  remove: (keys) => browser.storage.local.remove(keys),
  enableFrame,
  disableFrame,
};

/** Gives the site's permission back unless a page that is on, or an allowed frame, still needs it. */
export async function releasePattern(origin: string): Promise<void> {
  const pattern = originPattern(origin);
  if (patternInUse(await frameDeps.all(), parseSite, pattern)) return;
  await browser.permissions.remove({ origins: [pattern] }).catch(() => false);
}

/** A page was turned off: its frames' scripts and permissions go too, unless used elsewhere. */
export async function pageTurnedOff(page: string): Promise<void> {
  const frames = allowedFrames({ ...(await readSite(page)), enabled: true });
  // Forgotten, not just paused: turning the page on again must not bring them back without a press.
  if (frames.length > 0) await updateSite(page, (site) => ({ ...site, frames: {} }));
  await unregisterUnused(frameDeps, frames);
  for (const frame of [page, ...frames]) await releasePattern(frame);
}

export async function takeCensus(tabId: number): Promise<SeenFrame[]> {
  const results = await browser.scripting
    .executeScript({ target: { tabId, allFrames: true }, func: censusFrame })
    .catch(() => []);
  return readCensus(results);
}

async function describeFrames(tabId: number): Promise<FramesReply> {
  const seen = await takeCensus(tabId);
  const page = seen.find((frame) => frame.frameId === 0)?.origin ?? "";
  const site = parseSite((await browser.storage.local.get(siteKey(page)))[siteKey(page)]);
  const sites = page === "" ? [] : frameSites(seen, page, allowedFrames(site));
  return { sites: sites.slice(0, 30), listen: framesForListening(seen) };
}

async function run(message: FrameAdmin): Promise<unknown> {
  switch (message.type) {
    case "enable-frame":
      await enableFrame(message.frame, message.tabId);
      return { ok: true };
    case "disable-frame": {
      const site = await readSite(message.page);
      await browser.storage.local.set({
        [siteKey(message.page)]: withoutFrame(site, message.frame),
      });
      await unregisterUnused(frameDeps, [message.frame]);
      await releasePattern(message.frame);
      return { ok: true };
    }
    case "frames":
      return describeFrames(message.tabId);
    case "box-frame":
      return { frameId: boxFrame(message.tabId) };
  }
}

/** From the extension's own pages only (checked by the caller). false = not one of these. */
export function answerFrameAdmin(raw: unknown, respond: (reply: unknown) => void): boolean {
  const parsed = frameAdminSchema.safeParse(raw);
  if (!parsed.success) return false;
  run(parsed.data).then(respond, () => respond({ ok: false }));
  return true;
}
