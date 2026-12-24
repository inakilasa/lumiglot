// Which <video> on a page is "the film": big enough, visible, and playing if one is. Pure.

export interface VideoFacts {
  /** Visible area in window pixels (cut by the window). */
  area: number;
  playing: boolean;
}

/** Smaller than this is a thumbnail, a preview or an ad corner, not the film. */
export const MIN_FILM_AREA = 200 * 112;
const PLAYING_WEIGHT = 4;

/**
 * Keeps the current video while it is still a candidate, unless it is paused and another one plays
 * (the page swapped the film). Otherwise the biggest visible one, a playing one counting more.
 */
export function chooseVideo<T>(
  items: ReadonlyArray<{ video: T; facts: VideoFacts }>,
  current: T | null,
): T | null {
  const eligible = items.filter((item) => item.facts.area >= MIN_FILM_AREA);
  const kept = eligible.find((item) => item.video === current);
  const playing = eligible.filter((item) => item.facts.playing);
  // A paused film next to a smaller playing preview (a trailer, a backdrop) stays the film.
  const bigger = playing.some((item) => item.facts.area >= (kept?.facts.area ?? 0));
  if (kept && (kept.facts.playing || !bigger)) return kept.video;
  let best: { video: T; score: number } | null = null;
  for (const item of eligible) {
    const score = item.facts.area * (item.facts.playing ? PLAYING_WEIGHT : 1);
    if (!best || score > best.score) best = { video: item.video, score };
  }
  return best?.video ?? null;
}

/** Visible area of a rectangle in a window of the given size. */
export function visibleArea(
  rect: { left: number; top: number; width: number; height: number },
  viewport: { width: number; height: number },
): number {
  const width = Math.min(rect.left + rect.width, viewport.width) - Math.max(rect.left, 0);
  const height = Math.min(rect.top + rect.height, viewport.height) - Math.max(rect.top, 0);
  return width > 0 && height > 0 ? width * height : 0;
}
