// Where the box goes right now: follows the video rectangle, applies the stored (or usual) place.
import type { AdapterSession } from "../services/adapter";
import { DEFAULT_SETTINGS, type Settings } from "../shared/settings";
import type { BoxView } from "./box";
import type { Layer } from "./layer";
import {
  boxRect,
  boxWidthPx,
  type Placement,
  type Rect,
  usualPlacement,
  visibleBounds,
} from "./placement";

const FONT_FRACTION_OF_VIDEO_HEIGHT = 0.045;

const toRect = (rect: DOMRectReadOnly): Rect => ({
  left: rect.left,
  top: rect.top,
  width: rect.width,
  height: rect.height,
});

export interface Area {
  video: Rect;
  bounds: Rect;
}

export interface Layout {
  settings: Settings;
  stored: Placement | undefined;
  /** The box while a drag is going on. */
  preview: Rect | undefined;
  /** Called after every placement: the panel follows the box. `null` = no picture. */
  afterPlace: ((box: Rect | null, area: Area | null) => void) | undefined;
  area(): Area | null;
  currentBox(area: Area): Rect;
  run(): void;
}

export function createLayout(
  win: Window,
  session: AdapterSession,
  layer: Layer,
  view: BoxView,
): Layout {
  const layout: Layout = {
    settings: DEFAULT_SETTINGS,
    stored: undefined,
    preview: undefined,
    afterPlace: undefined,
    area() {
      const raw = session.videoRect();
      if (!raw) return null;
      const video = toRect(raw);
      const bounds = visibleBounds(video, { width: win.innerWidth, height: win.innerHeight });
      return bounds ? { video, bounds } : null;
    },
    currentBox({ video, bounds }) {
      const placement = layout.stored ?? usualPlacement(video);
      const height = view.setWidth(boxWidthPx(placement, video, bounds));
      return boxRect(placement, video, height, bounds);
    },
    run() {
      layer.ensureOnTop();
      const area = layout.area();
      view.setHidden(area === null);
      if (!area) return layout.afterPlace?.(null, null);
      view.setLook({
        fontSizePx:
          Math.max(14, area.video.height * FONT_FRACTION_OF_VIDEO_HEIGHT) *
          layout.settings.textScale,
        backgroundOpacity: layout.settings.backgroundOpacity,
      });
      const box = layout.preview ? previewBox(view, layout.preview) : layout.currentBox(area);
      view.setWidth(box.width);
      view.place(box);
      layout.afterPlace?.(box, area);
    },
  };
  return layout;
}

/** During a drag the bottom edge stays where the user put it: the height changes as the text rewraps. */
function previewBox(view: BoxView, wanted: Rect): Rect {
  const height = view.setWidth(wanted.width);
  return { ...wanted, top: wanted.top + wanted.height - height, height };
}
