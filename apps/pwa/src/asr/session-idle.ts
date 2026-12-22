/**
 * Frees the model once it went unused for `ms` while `active()` holds (iPhone hotfix: inside a
 * session after its last window, or after the last session). A window in flight is never cut.
 */
export class SessionIdle {
  private inFlight = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly ms: number,
    /** Called when idle; `active()` false (no session, a probe) skips it. */
    private readonly free: () => void,
    private readonly active: () => boolean,
  ) {}

  /** Wraps one window: the timer waits while it runs and restarts after it. */
  async around<T>(run: () => Promise<T>): Promise<T> {
    this.inFlight += 1;
    this.cancel();
    try {
      return await run();
    } finally {
      this.inFlight -= 1;
      this.restart();
    }
  }

  /** (Re)starts the countdown, unless a window runs or no session wants the model. */
  restart(): void {
    this.cancel();
    if (this.inFlight > 0 || !this.active()) return;
    this.timer = setTimeout(() => {
      if (this.inFlight === 0 && this.active()) this.free();
    }, this.ms);
  }

  cancel(): void {
    clearTimeout(this.timer);
  }
}
