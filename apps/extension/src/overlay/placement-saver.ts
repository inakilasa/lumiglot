// Keys repeat fast: keep the place here and write it once the user pauses.
import type { Placement } from "./placement";

const SAVE_DELAY_MS = 300;

export interface PlacementSaver {
  remember(placement: Placement | undefined): void;
  /** Write what is waiting now (the page is going away). */
  flush(): void;
  /** Drop what is waiting without writing it. */
  cancel(): void;
  /** While a save is waiting, the local place is newer than what storage says. */
  waiting(): boolean;
}

export function createPlacementSaver(
  win: Window,
  save: (placement: Placement | undefined) => void,
): PlacementSaver {
  let timer: number | undefined;
  let pending: { placement: Placement | undefined } | undefined;
  const flush = () => {
    win.clearTimeout(timer);
    timer = undefined;
    if (pending) save(pending.placement);
    pending = undefined;
  };
  return {
    flush,
    cancel() {
      win.clearTimeout(timer);
      timer = undefined;
      pending = undefined;
    },
    waiting: () => timer !== undefined,
    remember(placement) {
      pending = { placement };
      win.clearTimeout(timer);
      timer = win.setTimeout(flush, SAVE_DELAY_MS);
    },
  };
}
