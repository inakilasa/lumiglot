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
  const report = {
    children: [] as ChildFrame[],
    inline: 0,
    incomplete: false,
    protectedMedia: false,
  };
  const originOf = (src: string, base: string) => {
    try {
      return src ? new URL(src, base).origin : "null";
    } catch {
      return "null";
    }
  };
  const walk = (doc: Document, depth: number) => {
    for (const media of Array.from(doc.querySelectorAll("video, audio")))
      if ((media as HTMLMediaElement).mediaKeys) report.protectedMedia = true;
    const frames = Array.from(doc.querySelectorAll("iframe, frame")) as HTMLIFrameElement[];
    // Frames in shadow roots, <object>/<embed> documents: the DOM walk would miss them.
    if (frames.length !== (doc.defaultView?.length ?? 0) || doc.querySelector("object, embed"))
      report.incomplete = true;
    for (const frame of frames) {
      let inner: Document | null = null;
      try {
        inner = frame.contentDocument;
      } catch {
        inner = null;
      }
      if (inner && depth < 5) {
        report.inline++;
        walk(inner, depth + 1);
        continue;
      }
      if (inner || report.children.length >= 50) report.incomplete = true;
      const rect = frame.getBoundingClientRect();
      const area = Math.round(Math.max(0, rect.width) * Math.max(0, rect.height));
      report.children.push({ origin: originOf(frame.src, doc.baseURI), area });
    }
  };
  walk(document, 0);
  const list = location.ancestorOrigins;
  return {
    ...report,
    children: report.children.slice(0, 50),
    origin: location.origin,
    ancestors: list ? Array.from(list) : null,
  };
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
