// One box per tab, even with several frames running the page script (M8-T2c, docs/adr/0014). Each
// running frame tells whether it has a film-sized video; the background picks one owner and tells
// every frame whether the box is theirs. Pure: the ports are plugged in by box-ports.ts.
//
// Order: the top page with a video (today's behaviour, unchanged) > a frame with a video (the lowest
// frame id, i.e. usually the oldest; stable when the worker restarts) > the top page without a video
// (it shows its notice). A frame without a video never owns the box.

export type Tell = (tabId: number, frameId: number, yours: boolean) => void;
export type OwnerChanged = (tabId: number, before: number | null, after: number | null) => void;

function score(frameId: number, video: boolean): number {
  if (frameId === 0) return video ? 3 : 1;
  return video ? 2 : 0;
}

export class BoxOwners {
  private readonly tabs = new Map<number, Map<number, boolean>>();
  private readonly told = new Map<string, boolean>();

  constructor(
    private readonly tell: Tell,
    private readonly changed: OwnerChanged = () => undefined,
  ) {}

  claim(tabId: number, frameId: number, video: boolean): void {
    const before = this.owner(tabId);
    const frames = this.tabs.get(tabId) ?? new Map<number, boolean>();
    frames.set(frameId, video);
    this.tabs.set(tabId, frames);
    this.settle(tabId, before);
  }

  leave(tabId: number, frameId: number): void {
    const frames = this.tabs.get(tabId);
    if (!frames?.has(frameId)) return;
    const before = this.owner(tabId);
    frames.delete(frameId);
    this.told.delete(`${tabId}:${frameId}`);
    if (frames.size === 0) this.tabs.delete(tabId);
    this.settle(tabId, before);
  }

  /** A frame opened a new port: tell it again at its next claim. */
  rejoin(tabId: number, frameId: number): void {
    this.told.delete(`${tabId}:${frameId}`);
  }

  /** The tab is gone or went to another page: forget it without telling anybody. */
  forget(tabId: number): void {
    const before = this.owner(tabId);
    for (const frameId of this.tabs.get(tabId)?.keys() ?? [])
      this.told.delete(`${tabId}:${frameId}`);
    this.tabs.delete(tabId);
    if (before !== null) this.changed(tabId, before, null);
  }

  /** Frame id holding the box in this tab, or null. */
  owner(tabId: number): number | null {
    let best: { frameId: number; score: number } | null = null;
    for (const [frameId, video] of this.tabs.get(tabId) ?? []) {
      const s = score(frameId, video);
      if (s === 0) continue;
      if (!best || s > best.score || (s === best.score && frameId < best.frameId))
        best = { frameId, score: s };
    }
    return best?.frameId ?? null;
  }

  private settle(tabId: number, before: number | null): void {
    const now = this.owner(tabId);
    for (const frameId of this.tabs.get(tabId)?.keys() ?? []) {
      const key = `${tabId}:${frameId}`;
      const yours = frameId === now;
      if (this.told.get(key) === yours) continue;
      this.told.set(key, yours);
      this.tell(tabId, frameId, yours);
    }
    if (before !== now) this.changed(tabId, before, now);
  }
}
