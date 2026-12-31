// What the extension can see of a tab's frames (M8-T2c, docs/adr/0014): run with
// `scripting.executeScript({ allFrames: true })`, which reaches only the frames whose site we have a
// permission for. Each one reports its origin, its ancestors' origins, whether any of its media
// elements (or those of same-origin frames inside it) holds MediaKeys, and the frames inside it that
// it cannot read. Only those facts: no page text, no URL path, nothing about the stream or keys.
import { z } from "../shared/zod";

export interface ChildFrame {
  /** Origin of the frame's address; "null" when it has none (sandboxed, srcdoc of another origin). */
  origin: string;
  /** Visible size of the frame element in its document, in CSS pixels. */
  area: number;
}

export interface FrameReport {
  origin: string;
  /** `location.ancestorOrigins`, nearest first; null where the browser has none (Firefox < 148). */
  ancestors: string[] | null;
  protectedMedia: boolean;
  children: ChildFrame[];
  /** Same-origin frames walked inside this one (they may also report themselves). */
  inline: number;
  /** Something could not be accounted for (frames in shadow roots, plugins, too many frames). */
  incomplete: boolean;
}

const MAX_CHILDREN = 50;
const MAX_DEPTH = 5;

/**
 * Injected as is into every reachable frame: it must not use anything from outside its own body
 * (the browser serialises the function). Same-origin frames inside are walked here, cross-origin
 * ones are listed as children. Anything it cannot account for sets `incomplete` (fails closed).
 */
export function censusFrame(): FrameReport {
  const out = { children: [] as ChildFrame[], inline: 0, incomplete: false, protectedMedia: false };
  type Dom = { dom?: { openOrClosedShadowRoot?: (el: Element) => ShadowRoot | null } };
  const shadowOf = (globalThis as { chrome?: Dom }).chrome?.dom?.openOrClosedShadowRoot;
  if (!shadowOf) out.incomplete = true; // closed shadow roots could hide frames: fail closed
  const walk = (doc: Document, depth: number) => {
    const roots: Array<Document | ShadowRoot> = [doc]; // frames and players can be in either
    for (let i = 0; i < roots.length; i++)
      for (const el of Array.from(roots[i]?.querySelectorAll("*") ?? [])) {
        // Only HTML elements can hold a shadow root, and the browser's call throws on any other (an SVG icon).
        if (el.namespaceURI !== "http://www.w3.org/1999/xhtml") continue;
        const root = shadowOf ? shadowOf(el) : el.shadowRoot;
        if (root && roots.length < 500) roots.push(root);
        else if (root) out.incomplete = true;
      }
    const all = (sel: string) => roots.flatMap((root) => Array.from(root.querySelectorAll(sel)));
    if (all("video, audio").some((m) => (m as HTMLMediaElement).mediaKeys))
      out.protectedMedia = true;
    // A count that does not add up, or plugin documents: frames we cannot list, fail closed.
    const inTree = doc.querySelectorAll("iframe, frame").length;
    if (inTree !== (doc.defaultView?.length ?? 0) || all("object, embed").length > 0)
      out.incomplete = true;
    for (const frame of all("iframe, frame") as HTMLIFrameElement[]) {
      const inner = frame.contentDocument; // null when cross-origin
      let origin = "null";
      try {
        origin = frame.src ? new URL(frame.src, doc.baseURI).origin : "null";
      } catch {
        // no usable address: stays "null" (never matched, so it refuses)
      }
      if (inner && depth < 5) {
        out.inline++;
        walk(inner, depth + 1);
        continue;
      }
      if (inner || out.children.length >= 50) out.incomplete = true;
      const r = frame.getBoundingClientRect();
      out.children.push({ origin, area: Math.round(Math.max(0, r.width) * Math.max(0, r.height)) });
    }
  };
  walk(document, 0);
  const list = location.ancestorOrigins;
  const ancestors = list ? Array.from(list) : null;
  return { ...out, children: out.children.slice(0, 50), origin: location.origin, ancestors };
}

const originText = z.string().max(300);
export const frameReportSchema = z.object({
  origin: originText,
  ancestors: z
    .array(originText)
    .max(MAX_DEPTH * 4)
    .nullable(),
  protectedMedia: z.boolean(),
  inline: z.number().int().min(0).max(1_000),
  incomplete: z.boolean(),
  children: z
    .array(z.object({ origin: originText, area: z.number().min(0).max(1e9) }))
    .max(MAX_CHILDREN),
});

export interface SeenFrame extends FrameReport {
  frameId: number;
}

/** Results of `executeScript`, validated; anything malformed is dropped (and then counts as unseen). */
export function readCensus(
  results: ReadonlyArray<{ frameId?: number; result?: unknown }>,
): SeenFrame[] {
  const seen: SeenFrame[] = [];
  for (const item of results) {
    const report = frameReportSchema.safeParse(item.result);
    if (report.success && typeof item.frameId === "number")
      seen.push({ ...report.data, frameId: item.frameId });
  }
  return seen;
}
