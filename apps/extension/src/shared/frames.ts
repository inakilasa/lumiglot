// Videos inside another site's frame (M8-T2c, docs/adr/0014). The user allows a frame's site INSIDE
// one page's site only: `site:<page>.frames[<frame>]`. The browser's host permission for the frame's
// site is wider (browsers cannot scope it to an embedder), so the page script stops in every frame
// that is not allowed in the tab's own page. Pure helpers.
import type { SiteState } from "./settings";
import { siteKeyPrefix } from "./settings";
import { originPattern, siteOrigin } from "./sites";

/** The frame sites the user allowed inside this page (only well-formed, non-refused origins). */
export function allowedFrames(site: SiteState): string[] {
  return Object.keys(site.frames ?? {}).filter((origin) => siteOrigin(origin) === origin);
}

/** A frame of `frame` may run the box inside a tab whose page is `site`. */
export function frameAllowedIn(site: SiteState, frame: string): boolean {
  return site.enabled && siteOrigin(frame) === frame && allowedFrames(site).includes(frame);
}

export function withFrame(site: SiteState, frame: string): SiteState {
  return { ...site, frames: { ...(site.frames ?? {}), [frame]: site.frames?.[frame] ?? {} } };
}

export function withoutFrame(site: SiteState, frame: string): SiteState {
  const frames = { ...(site.frames ?? {}) };
  delete frames[frame];
  return { ...site, frames };
}

/** Written before the browser's prompt (it can close the popup): "allow `frame` inside `page`". */
export const PENDING_FRAME_PREFIX = "pendingframe:";
export const pendingFrameKey = (page: string, frame: string) =>
  `${PENDING_FRAME_PREFIX}${page} ${frame}`;

export function parsePendingFrameKey(key: string): { page: string; frame: string } | null {
  if (!key.startsWith(PENDING_FRAME_PREFIX)) return null;
  const [page, frame, ...rest] = key.slice(PENDING_FRAME_PREFIX.length).split(" ");
  if (rest.length > 0 || page === undefined || frame === undefined) return null;
  if (siteOrigin(page) !== page || siteOrigin(frame) !== frame) return null;
  return { page, frame };
}

/** The port every running page script holds to the background (one box per tab). */
export const BOX_PORT = "lumiglot-box";

type Parse = (value: unknown) => SiteState;

/** Every (page, frame) pair the user allowed, from all stored values, for sites that are on. */
export function allowedPairs(
  all: Record<string, unknown>,
  parse: Parse,
): Array<{ page: string; frame: string }> {
  const pairs: Array<{ page: string; frame: string }> = [];
  for (const [key, value] of Object.entries(all)) {
    if (!key.startsWith(siteKeyPrefix)) continue;
    const page = siteOrigin(key.slice(siteKeyPrefix.length));
    const site = parse(value);
    if (page === null || !site.enabled) continue;
    for (const frame of allowedFrames(site)) pairs.push({ page, frame });
  }
  return pairs;
}

/** Is the browser permission for `pattern` still needed by a site that is on, or a frame allowed somewhere? */
export function patternInUse(all: Record<string, unknown>, parse: Parse, pattern: string): boolean {
  for (const [key, value] of Object.entries(all)) {
    if (!key.startsWith(siteKeyPrefix)) continue;
    const page = siteOrigin(key.slice(siteKeyPrefix.length));
    if (page !== null && parse(value).enabled && originPattern(page) === pattern) return true;
  }
  return allowedPairs(all, parse).some(({ frame }) => originPattern(frame) === pattern);
}

/** Is the frame site still allowed in some page (its registered frame script is still needed)? */
export function frameInUse(all: Record<string, unknown>, parse: Parse, frame: string): boolean {
  return allowedPairs(all, parse).some((pair) => pair.frame === frame);
}
