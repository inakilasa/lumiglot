// We only ever change a page's text track from "disabled" to "hidden" (loaded, not drawn), to read a
// track the page offers but does not show. This remembers each change and undoes it exactly.

export interface ModeTrack {
  mode: string;
}

export class TrackModes<T extends ModeTrack> {
  private readonly changed = new Map<T, string>();

  /** Make sure the track's cues load. A track the page shows or loads already is left as it is. */
  load(track: T): void {
    if (track.mode !== "disabled" || this.changed.has(track)) return;
    this.changed.set(track, track.mode);
    track.mode = "hidden";
  }

  /** Give back every track we changed except `keep`. A track the page has changed since is the page's. */
  restoreExcept(keep: ReadonlySet<T> = new Set()): void {
    for (const [track, was] of [...this.changed]) {
      if (keep.has(track)) continue;
      this.changed.delete(track);
      if (track.mode === "hidden") track.mode = was;
    }
  }
}
