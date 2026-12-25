// Frames allowed inside a page (docs/adr/0014): finishing the popup's job when the browser's prompt
// closed it, and dropping frames whose permission went away. Pure with injected parts (tested with fakes).
import {
  allowedFrames,
  frameInUse,
  PENDING_FRAME_PREFIX,
  parsePendingFrameKey,
  withFrame,
  withoutFrame,
} from "../shared/frames";
import { parseSite, siteKey, siteKeyPrefix } from "../shared/settings";
import { originPattern, PENDING_MAX_AGE_MS, siteOrigin } from "../shared/sites";
import { z } from "../shared/zod";

export interface FrameDeps {
  now(): number;
  all(): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string[]): Promise<void>;
  /** Register the frame script for that site and start it in the tab's frames. */
  enableFrame(frame: string, tabId: number): Promise<void>;
  /** Unregister the frame script for that site. */
  disableFrame(frame: string): Promise<void>;
}

const pendingSchema = z.object({ tabId: z.number().int(), at: z.number() });

/** The user said yes in the browser's prompt for a frame's site: allow it inside that page only. */
export async function finishPendingFrames(
  deps: FrameDeps,
  added: readonly string[],
): Promise<void> {
  const all = await deps.all();
  for (const [key, value] of Object.entries(all)) {
    if (!key.startsWith(PENDING_FRAME_PREFIX)) continue;
    const pair = parsePendingFrameKey(key);
    const pending = pendingSchema.safeParse(value);
    if (!pair || !pending.success || deps.now() - pending.data.at > PENDING_MAX_AGE_MS) {
      await deps.remove([key]);
      continue;
    }
    if (!added.includes(originPattern(pair.frame))) continue;
    await deps.remove([key]);
    // Read again right before writing, and change only `frames` (never write back an old `enabled`).
    const site = parseSite((await deps.all())[siteKey(pair.page)]);
    if (!site.enabled) continue; // the page was turned off meanwhile
    await deps.set({ [siteKey(pair.page)]: withFrame(site, pair.frame) });
    await deps.enableFrame(pair.frame, pending.data.tabId).catch(() => undefined);
  }
}

/** Frames whose site lost its permission are no longer allowed anywhere. */
export async function dropFramesWithoutPermission(
  deps: FrameDeps,
  removed: readonly string[],
): Promise<void> {
  const dropped = new Set<string>();
  for (const key of Object.keys(await deps.all())) {
    if (!key.startsWith(siteKeyPrefix) || siteOrigin(key.slice(siteKeyPrefix.length)) === null)
      continue;
    // Read again right before writing, and change only `frames` (never write back an old `enabled`).
    let site = parseSite((await deps.all())[key]);
    const gone = allowedFrames(site).filter((frame) => removed.includes(originPattern(frame)));
    if (gone.length === 0) continue;
    for (const frame of gone) {
      site = withoutFrame(site, frame);
      dropped.add(frame);
    }
    await deps.set({ [key]: site });
  }
  for (const frame of dropped) await deps.disableFrame(frame);
}

/** After a frame or a page was turned off: unregister the frame scripts no page needs any more. */
export async function unregisterUnused(deps: FrameDeps, frames: readonly string[]): Promise<void> {
  const all = await deps.all();
  for (const frame of frames) {
    if (!frameInUse(all, parseSite, frame)) await deps.disableFrame(frame);
  }
}
