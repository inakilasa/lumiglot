// Ties one adapter session to the box: follows the video, shows the cue at the film time,
// remembers the place per site. No page text ever becomes HTML.
import { activeCueIndex } from "@lumiglot/subtitles";
import type { AdapterSession } from "../services/adapter";
import { DEFAULT_SETTINGS, type Settings, type SiteState } from "../shared/settings";
import { type BoxLabels, type BoxView, createBox } from "./box";
import { bindBoxInput } from "./box-input";
import { createLayer, type Layer } from "./layer";
import {
  boxRect,
  boxWidthPx,
  type Placement,
  placementFromRect,
  type Rect,
  usualPlacement,
  visibleBounds,
} from "./placement";

export interface ControllerDeps {
  doc: Document;
  session: AdapterSession;
  labels: BoxLabels;
  /** Remember (or forget, with undefined) the place for this site. */
  savePlacement(placement: Placement | undefined): void;
}

const TICK_MS = 100;
const FONT_FRACTION_OF_VIDEO_HEIGHT = 0.045;

export interface Controller {
  update(settings: Settings, site: SiteState): void;
  setAdjusting(on: boolean): void;
  isAdjusting(): boolean;
  dispose(): void;
}

const toRect = (rect: DOMRectReadOnly): Rect => ({
  left: rect.left,
  top: rect.top,
  width: rect.width,
  height: rect.height,
});

export function createController(deps: ControllerDeps): Controller {
  const { doc, session } = deps;
  const win = doc.defaultView as Window;
  const layer: Layer = createLayer(doc);
  const view: BoxView = createBox(layer, deps.labels);
  let settings: Settings = DEFAULT_SETTINGS;
  let stored: Placement | undefined;
  let preview: Rect | undefined;
  let adjusting = false;
  let shownText = "\u0000";

  const geometry = () => {
    const raw = session.videoRect();
    if (!raw) return null;
    const video = toRect(raw);
    const bounds = visibleBounds(video, { width: win.innerWidth, height: win.innerHeight });
    return bounds ? { video, bounds } : null;
  };

  const currentBox = (video: Rect, bounds: Rect): Rect => {
    const placement = stored ?? usualPlacement(video);
    const height = view.setWidth(boxWidthPx(placement, video, bounds));
    return boxRect(placement, video, height, bounds);
  };

  const layout = () => {
    layer.ensureOnTop();
    const area = geometry();
    view.setHidden(area === null);
    if (!area) return;
    const { video, bounds } = area;
    view.setLook({
      fontSizePx: Math.max(14, video.height * FONT_FRACTION_OF_VIDEO_HEIGHT) * settings.textScale,
      backgroundOpacity: settings.backgroundOpacity,
    });
    if (preview) {
      view.setWidth(preview.width);
      view.place(preview);
      return;
    }
    const box = currentBox(video, bounds);
    view.setWidth(box.width);
    view.place(box);
  };

  const showCue = () => {
    const time = session.timeMs();
    const cues = session.cues();
    const index = time === null ? -1 : activeCueIndex(cues, time);
    const text = index >= 0 ? (cues[index]?.text ?? "") : "";
    const key = `${text}|${adjusting}`;
    if (key === shownText) return;
    shownText = key;
    view.setLines(text === "" ? [] : text.split("\n"), adjusting);
    layout();
  };

  const input = bindBoxInput(view, {
    current() {
      const area = geometry();
      return area ? { box: currentBox(area.video, area.bounds), ...area } : null;
    },
    preview(rect) {
      preview = rect;
      layout();
    },
    commit(rect) {
      preview = undefined;
      const area = geometry();
      if (!area) return;
      stored = placementFromRect(rect, area.video);
      deps.savePlacement(stored);
      layout();
    },
    reset() {
      preview = undefined;
      stored = undefined;
      deps.savePlacement(undefined);
      layout();
    },
  });

  const relayout = () => layout();
  const opts = { capture: true, passive: true } as const;
  win.addEventListener("scroll", relayout, opts);
  win.addEventListener("resize", relayout, opts);
  doc.addEventListener("fullscreenchange", relayout);
  const unsubscribe = session.onChange(() => {
    shownText = "\u0000";
    showCue();
    layout();
  });
  const observer = new ResizeObserver(relayout);
  const videoElement = session.videoElement();
  if (videoElement) observer.observe(videoElement);
  // Layout shifts nobody tells us about (a player that animates, an ad): look again a few times a second.
  const timer = win.setInterval(() => {
    showCue();
    layout();
  }, TICK_MS);

  return {
    update(nextSettings, site) {
      settings = nextSettings;
      stored = site.placement;
      preview = undefined;
      showCue();
      layout();
    },
    setAdjusting(on) {
      adjusting = on;
      view.setAdjusting(on);
      shownText = "\u0000";
      showCue();
    },
    isAdjusting: () => adjusting,
    dispose() {
      win.clearInterval(timer);
      observer.disconnect();
      unsubscribe();
      input();
      win.removeEventListener("scroll", relayout, opts);
      win.removeEventListener("resize", relayout, opts);
      doc.removeEventListener("fullscreenchange", relayout);
      layer.remove();
      session.dispose();
    },
  };
}
