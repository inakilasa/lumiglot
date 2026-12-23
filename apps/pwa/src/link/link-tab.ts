/** Only one tab of the app may be in the room (two would replace each other). */
export interface TabLock {
  /** Resolves with the way to let go, or null when another tab holds it. */
  tryAcquire(): Promise<(() => void) | null>;
  /** Waits until the other tab lets go (null when aborted). */
  acquire(signal: AbortSignal): Promise<(() => void) | null>;
}

/**
 * True when this tab owns the link now. Otherwise says it is waiting and, if the other tab
 * goes, takes over by itself and calls `granted`. `current` says whether this start is still
 * the latest one; a stale one gives the lock straight back.
 */
export async function claimTab(
  lock: TabLock | undefined,
  current: () => boolean,
  hooks: {
    keep: (stop: () => void) => void;
    waiting: (on: boolean) => void;
    granted: () => Promise<void>;
  },
): Promise<boolean> {
  if (!lock) return true;
  const release = await lock.tryAcquire();
  if (!current()) {
    release?.();
    return false;
  }
  if (release) {
    hooks.keep(release);
    return true;
  }
  const waiting = new AbortController();
  hooks.keep(() => waiting.abort());
  hooks.waiting(true);
  void lock.acquire(waiting.signal).then(async (granted) => {
    if (!granted) return;
    if (!current()) return granted();
    hooks.keep(granted);
    hooks.waiting(false);
    try {
      await hooks.granted();
    } catch {
      granted(); // could not start: do not sit on the lock of a service that is not running
    }
  });
  return false;
}
