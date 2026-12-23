/** A hidden tab this long gives the link to a visible tab that is waiting for it. */
export const YIELD_AFTER_HIDDEN_MS = 30_000;

/** Only one tab of the app may be in the room (two would replace each other). */
export interface TabLock {
  /** Resolves with the way to let go, or null when another tab holds it. */
  tryAcquire(onLost: () => void): Promise<(() => void) | null>;
  /** Waits until the other tab lets go (null when aborted). */
  acquire(signal: AbortSignal, onLost: () => void): Promise<(() => void) | null>;
  /** Takes it from the tab that holds it (the user chose "use it here"). */
  steal(onLost: () => void): Promise<(() => void) | null>;
  /** True when another (visible) tab is waiting for it. */
  contended(): Promise<boolean>;
}

/** A hidden tab yields only when it has been hidden for a while and someone else wants it. */
export function shouldYield(hiddenSince: number | null, now: number, contended: boolean): boolean {
  return hiddenSince !== null && contended && now - hiddenSince >= YIELD_AFTER_HIDDEN_MS;
}

export interface TabHooks {
  keep: (stop: () => void) => void;
  waiting: (on: boolean) => void;
  granted: () => Promise<void>;
  /** The lock was taken from this tab by "use it here" in another one. */
  lost: () => void;
}

/**
 * True when this tab owns the link now. Otherwise says it is waiting and, if the other tab
 * goes, takes over by itself and calls `granted`. A hidden tab never queues (`queue` false):
 * it would take the link from a visible one when the holder yields, and the two would pass
 * it back and forth. `current` says whether this start is still the latest one; a stale
 * one gives the lock straight back.
 */
export async function claimTab(
  lock: TabLock | undefined,
  current: () => boolean,
  hooks: TabHooks,
  queue = true,
): Promise<boolean> {
  if (!lock) return true;
  const release = await lock.tryAcquire(hooks.lost);
  if (!current()) {
    release?.();
    return false;
  }
  if (release) {
    hooks.keep(release);
    return true;
  }
  hooks.waiting(true);
  if (!queue) return false;
  const waiting = new AbortController();
  hooks.keep(() => waiting.abort());
  void lock.acquire(waiting.signal, hooks.lost).then(async (granted) => {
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

/** "Use it here": the lock now, whoever holds it. True when this tab owns it (then `granted`). */
export async function stealTab(
  lock: TabLock | undefined,
  current: () => boolean,
  hooks: TabHooks,
): Promise<boolean> {
  const release = await lock?.steal(hooks.lost);
  if (!release) return false;
  if (!current()) {
    release();
    return false;
  }
  hooks.keep(release);
  hooks.waiting(false);
  try {
    await hooks.granted();
  } catch {
    release();
    return false;
  }
  return true;
}

/** What the coordinator needs from the service that owns it. */
export interface TabHost {
  generation(): number;
  keep(stop: () => void): void;
  /** Starts (or restarts) the connection of generation `generation`. */
  connect(generation: number): Promise<void>;
  /** Stops the connection (keeps the stored link). */
  stop(): void;
  start(): Promise<void>;
  hasDevice(): boolean;
  changed(): void;
}

/**
 * One tab per device is in the room. This tab may be waiting for it (only while visible), may
 * take it ("use it here"), loses it when another tab takes it, and lets it go after being
 * hidden for a while if a visible tab is waiting.
 */
export class TabCoordinator {
  waiting = false;
  #sleeping = false;
  #yielding = false;
  #hiddenAt: number | null = null;
  readonly #deps: { lock: TabLock | undefined; hidden: () => boolean; now: () => number };
  readonly #host: TabHost;

  constructor(
    deps: { lock: TabLock | undefined; hidden: () => boolean; now: () => number },
    host: TabHost,
  ) {
    this.#deps = deps;
    this.#host = host;
    this.#hiddenAt = deps.hidden() ? deps.now() : null;
  }

  /** The service stopped by itself: nothing is waited for any more. */
  reset(): void {
    this.waiting = false;
  }

  /** True when this tab owns the link; otherwise waits (only while visible) for the other. */
  async take(generation: number): Promise<boolean> {
    const hidden = this.#deps.hidden();
    const taken = await claimTab(
      this.#deps.lock,
      () => generation === this.#host.generation(),
      this.#hooks(generation),
      !hidden,
    );
    if (!taken && hidden && generation === this.#host.generation()) this.#sleeping = true;
    return taken;
  }

  async takeOverTab(): Promise<void> {
    if (!this.#deps.lock || this.#host.hasDevice()) return;
    this.#host.stop();
    const generation = this.#host.generation();
    const hooks = this.#hooks(generation);
    const taken = await stealTab(
      this.#deps.lock,
      () => generation === this.#host.generation(),
      hooks,
    );
    if (!taken && generation === this.#host.generation()) hooks.waiting(true); // still offer it
  }

  /** Page visibility changed. True when it was fully handled here (the tab went to sleep or woke). */
  onVisibility(hidden: boolean): boolean {
    this.#hiddenAt = hidden ? this.#deps.now() : null;
    if (hidden && this.waiting) return this.#sleep(); // a hidden tab never waits in line
    if (!hidden && this.#sleeping) {
      this.#sleeping = false;
      void this.#host.start();
      return true;
    }
    return false;
  }

  /** Call on each tick while hidden. */
  yieldIfWanted(): void {
    const lock = this.#deps.lock;
    if (!lock || this.#yielding || !this.#host.hasDevice()) return;
    if (!shouldYield(this.#hiddenAt, this.#deps.now(), true)) return;
    this.#yielding = true;
    void lock.contended().then(
      (wanted) => {
        this.#yielding = false;
        if (wanted && this.#hiddenAt !== null) this.#sleep();
      },
      () => {
        this.#yielding = false;
      },
    );
  }

  #sleep(): boolean {
    this.#host.stop();
    this.#sleeping = true;
    this.#host.changed();
    return true;
  }

  #hooks(generation: number): TabHooks {
    return {
      keep: (stop) => this.#host.keep(stop),
      waiting: (on) => {
        this.waiting = on;
        this.#host.changed();
      },
      granted: () => this.#host.connect(generation),
      lost: () => {
        // The other tab took the link: stay out of its way (no taking it back by ourselves).
        if (generation !== this.#host.generation()) return;
        this.#host.stop();
        void this.#host.start();
      },
    };
  }
}
