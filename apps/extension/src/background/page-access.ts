// Which page-script messages the background answers (docs/adr/0011, 0014). Only scripts of this
// extension (pages cannot message an extension: no `externally_connectable`), in a tab, and:
// - in the top frame of a site the user turned on, or
// - in a frame whose site the user allowed INSIDE the tab's page (never on any other page).
// netflix.com is refused as page and as frame at any depth (docs/adr/0012).
import { frameAllowedIn } from "../shared/frames";
import type { SiteState } from "../shared/settings";
import { isRefusedSite, siteOrigin } from "../shared/sites";
import { z } from "../shared/zod";

export interface PageSender {
  id?: string | undefined;
  url?: string | undefined;
  origin?: string | undefined;
  frameId?: number | undefined;
  tab?: { id?: number | undefined; url?: string | undefined } | undefined;
}

export interface Access {
  tabId: number;
  frameId: number;
  /** The tab's page site: where the settings, the own file and the allowed frames live. */
  page: string;
  /** The frame's own site, or null in the top frame. */
  frame: string | null;
  /** The tab's page address (the own file belongs to it). */
  pageUrl: string | undefined;
}

type ReadSite = (origin: string) => Promise<SiteState>;

export async function pageAccess(
  sender: PageSender,
  runtimeId: string,
  readSite: ReadSite,
): Promise<Access | null> {
  const tabId = sender.tab?.id;
  if (sender.id !== runtimeId || tabId === undefined) return null;
  const frameId = sender.frameId ?? 0;
  const own = siteOrigin(sender.url);
  if (own === null) return null;
  if (sender.origin !== undefined && sender.origin !== own) return null; // about:blank, sandboxed
  if (frameId === 0)
    return (await readSite(own)).enabled
      ? { tabId, frameId, page: own, frame: null, pageUrl: sender.url }
      : null;
  const page = siteOrigin(sender.tab?.url);
  if (page === null || page === own) return null; // a same-site frame is not "another site's frame"
  if (!frameAllowedIn(await readSite(page), own)) return null;
  return { tabId, frameId, page, frame: own, pageUrl: sender.tab?.url };
}

/** A frame script says where it sits, from its own `location` (pages cannot change what it reads). */
export const frameHelloSchema = z.object({
  type: z.literal("frame-hello"),
  /** `location.ancestorOrigins`, nearest first; null where the browser has none. */
  ancestors: z.array(z.string().max(300)).max(20).nullable(),
  /** The frame's parent is the top page. */
  direct: z.boolean(),
});
export type FrameHello = z.infer<typeof frameHelloSchema>;

/**
 * The chain ends at the tab's page, holds no refused site, and every frame in between is the page's
 * own site or one the user allowed in it. Unknown chain (older Firefox): only a direct child.
 */
export function ancestorsOk(hello: FrameHello, page: string, allowed: readonly string[]): boolean {
  if (hello.ancestors === null) return hello.direct;
  if (hello.ancestors.length === 0 || hello.ancestors.at(-1) !== page) return false;
  if (hello.ancestors.some((origin) => origin === "null" || isRefusedSite(`${origin}/`)))
    return false;
  return hello.ancestors
    .slice(0, -1)
    .every((origin) => origin === page || allowed.includes(origin));
}
