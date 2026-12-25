// Where a running page script reads its state and keeps the box's place (docs/adr/0011, 0014):
// the top page uses its own site's record; a frame uses the record of the TAB's page, under the
// frame's site, so a frame allowed in one page never turns anything on elsewhere.
import { frameAllowedIn } from "../shared/frames";
import { readSite, type SiteState, siteKey, updateSite, writeSite } from "../shared/settings";
import type { Placement } from "./placement";

export interface PageScope {
  /** The storage key whose changes matter. */
  readonly key: string;
  /** The state to show with, or null when this script must stop (turned off). */
  read(): Promise<SiteState | null>;
  savePlacement(placement: Placement | undefined): void;
}

export function topScope(origin: string): PageScope {
  let last: SiteState = { enabled: true };
  return {
    key: siteKey(origin),
    async read() {
      last = await readSite(origin);
      return last.enabled ? last : null;
    },
    savePlacement(placement) {
      // One write, started at once (a page that is going away cannot finish a read first). It keeps
      // the rest of the record as last read (the frames allowed in this page).
      void writeSite(origin, { ...last, enabled: true, placement });
    },
  };
}

export function frameScope(page: string, frame: string): PageScope {
  let last: SiteState = { enabled: false };
  return {
    key: siteKey(page),
    async read() {
      last = await readSite(page);
      if (!frameAllowedIn(last, frame)) return null;
      return { enabled: true, placement: last.frames?.[frame]?.placement };
    },
    savePlacement(placement) {
      // Read again before writing (a drag is no hurry): never brings back a frame or "on" undone meanwhile.
      void updateSite(page, (site) =>
        frameAllowedIn(site, frame)
          ? { ...site, frames: { ...(site.frames ?? {}), [frame]: { placement } } }
          : site,
      );
    },
  };
}

/** A video big enough to be the film (its own size: one scrolled out of view still counts). */
export function hasFilmVideo(doc: Document, minArea: number): boolean {
  return Array.from(doc.querySelectorAll("video")).some((video) => {
    const rect = video.getBoundingClientRect();
    return rect.width * rect.height >= minArea;
  });
}
