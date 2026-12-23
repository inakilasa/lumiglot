// Where the subtitle box sits, as fractions of the VIDEO rectangle so the place survives another
// size, a resize of the window and full screen. Pure geometry: no DOM.

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** `left` and `width` are fractions of the video width, `bottom` of its height (bottom edge of the box up from the video's bottom). */
export interface Placement {
  left: number;
  bottom: number;
  width: number;
}

export const MIN_WIDTH_FRACTION = 0.2;
const MIN_WIDTH_PX = 160;
const USUAL_WIDTH = 0.7;
// Clear of the player's own controls (YouTube, Jellyfin and friends keep about 50-60 px at the bottom).
const USUAL_BOTTOM_PX = 72;
const USUAL_BOTTOM_FRACTION = 0.12;

const clamp = (value: number, low: number, high: number) =>
  Math.min(Math.max(value, low), Math.max(low, high));

export const right = (rect: Rect) => rect.left + rect.width;
export const bottomOf = (rect: Rect) => rect.top + rect.height;

/** The usual place: bottom centre, above the controls. */
export function usualPlacement(video: Rect): Placement {
  const bottomPx = Math.max(USUAL_BOTTOM_PX, video.height * USUAL_BOTTOM_FRACTION);
  return {
    left: (1 - USUAL_WIDTH) / 2,
    bottom: video.height > 0 ? Math.min(bottomPx / video.height, 0.4) : USUAL_BOTTOM_FRACTION,
    width: USUAL_WIDTH,
  };
}

/** The part of the video the user can see: the video rectangle cut by the window. `null` = none. */
export function visibleBounds(
  video: Rect,
  viewport: { width: number; height: number },
): Rect | null {
  const left = Math.max(video.left, 0);
  const top = Math.max(video.top, 0);
  const rightEdge = Math.min(right(video), viewport.width);
  const bottomEdge = Math.min(bottomOf(video), viewport.height);
  if (rightEdge - left < 1 || bottomEdge - top < 1) return null;
  return { left, top, width: rightEdge - left, height: bottomEdge - top };
}

/** Width of the box in pixels for a placement, never wider than what is visible nor thinner than a readable minimum. */
export function boxWidthPx(placement: Placement, video: Rect, bounds: Rect): number {
  const wanted = placement.width * video.width;
  return clamp(wanted, Math.min(MIN_WIDTH_PX, bounds.width), bounds.width);
}

/** The box in window pixels, kept inside `bounds` whatever the placement says. */
export function boxRect(placement: Placement, video: Rect, boxHeight: number, bounds: Rect): Rect {
  const width = boxWidthPx(placement, video, bounds);
  const height = Math.min(boxHeight, bounds.height);
  const left = clamp(video.left + placement.left * video.width, bounds.left, right(bounds) - width);
  const bottomEdge = clamp(
    bottomOf(video) - placement.bottom * video.height,
    bounds.top + height,
    bottomOf(bounds),
  );
  return { left, top: bottomEdge - height, width, height };
}

/** The placement that puts the box at `box`. */
export function placementFromRect(box: Rect, video: Rect): Placement {
  if (video.width <= 0 || video.height <= 0) return usualPlacement(video);
  return {
    left: (box.left - video.left) / video.width,
    bottom: (bottomOf(video) - bottomOf(box)) / video.height,
    width: box.width / video.width,
  };
}

export function movedBox(box: Rect, dx: number, dy: number, bounds: Rect): Rect {
  return {
    ...box,
    left: clamp(box.left + dx, bounds.left, right(bounds) - box.width),
    top: clamp(box.top + dy, bounds.top, bottomOf(bounds) - box.height),
  };
}

/** Resize by an edge: `edge` is the side being dragged; the opposite side stays where it is. */
export function resizedBox(box: Rect, edge: "left" | "right", dx: number, bounds: Rect): Rect {
  const minWidth = Math.min(MIN_WIDTH_PX, bounds.width);
  if (edge === "right") {
    const width = clamp(box.width + dx, minWidth, right(bounds) - box.left);
    return { ...box, width };
  }
  const rightEdge = right(box);
  const width = clamp(box.width - dx, minWidth, rightEdge - bounds.left);
  return { ...box, left: rightEdge - width, width };
}

export function isValidPlacement(p: Placement): boolean {
  return (
    Number.isFinite(p.left) &&
    Number.isFinite(p.bottom) &&
    Number.isFinite(p.width) &&
    p.width >= MIN_WIDTH_FRACTION &&
    p.width <= 1
  );
}
