// Decisions from a frame census (docs/adr/0014). Pure.
import { MIN_FILM_AREA } from "../services/generic-video";
import { isRefusedSite, siteOrigin } from "../shared/sites";
import type { SeenFrame } from "./frame-census";

/** ok: every frame was looked at and none holds protected media. */
export type FramesForListening = "ok" | "protected" | "unseen";

function countBy(items: readonly string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item, (counts.get(item) ?? 0) + 1);
  return counts;
}

/**
 * Listening hears the whole tab, so every frame counts. A frame is "seen" when the census ran in it.
 * Every frame listed by a seen frame needs a seen frame of that origin, and every ancestor of a seen
 * frame must be a seen origin (a frame we cannot read may sit between). Anything unknown refuses.
 */
export function framesForListening(seen: readonly SeenFrame[]): FramesForListening {
  const top = seen.find((frame) => frame.frameId === 0);
  if (!top) return "unseen";
  if (seen.some((frame) => frame.protectedMedia)) return "protected";
  const inner = seen.filter((frame) => frame.frameId !== 0);
  const available = countBy(inner.map((frame) => frame.origin));
  const needed = countBy(seen.flatMap((frame) => frame.children.map((child) => child.origin)));
  for (const [origin, count] of needed) {
    if (origin === "null" || (available.get(origin) ?? 0) < count) return "unseen";
  }
  const origins = new Set(seen.map((frame) => frame.origin));
  for (const frame of inner) {
    if (frame.ancestors === null) return "unseen";
    if (frame.ancestors.some((origin) => !origins.has(origin))) return "unseen";
  }
  return "ok";
}

export interface FrameSite {
  origin: string;
  /** netflix.com and the like: never offered (docs/adr/0012). */
  refused: boolean;
  /** Already allowed inside this page. */
  allowed: boolean;
}

/** Other sites' frames big enough to hold the film, for the popup; allowed ones are always listed. */
export function frameSites(
  seen: readonly SeenFrame[],
  pageOrigin: string,
  allowed: readonly string[],
): FrameSite[] {
  const sites = new Map<string, FrameSite>();
  for (const child of seen.flatMap((frame) => frame.children)) {
    const url = child.origin === "null" ? undefined : `${child.origin}/`;
    const refused = isRefusedSite(url);
    const origin = refused ? child.origin : siteOrigin(url);
    if (origin === null || origin === pageOrigin || child.area < MIN_FILM_AREA) continue;
    sites.set(origin, { origin, refused, allowed: !refused && allowed.includes(origin) });
  }
  for (const origin of allowed) {
    if (!sites.has(origin)) sites.set(origin, { origin, refused: false, allowed: true });
  }
  return [...sites.values()].sort((a, b) => a.origin.localeCompare(b.origin));
}
