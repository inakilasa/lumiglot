export interface RateLimiter {
  /**
   * Runs `task` once its turn comes: calls start at least `minIntervalMs` apart. Tasks run one
   * after another, so each must settle (ProviderCtx requests always do: they time out).
   */
  schedule<T>(task: () => Promise<T>): Promise<T>;
}

export interface RateLimiterOptions {
  minIntervalMs: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

const realSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function createRateLimiter(options: RateLimiterOptions): RateLimiter {
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? realSleep;
  let nextSlot = Number.NEGATIVE_INFINITY;
  let queue: Promise<unknown> = Promise.resolve();

  return {
    schedule<T>(task: () => Promise<T>): Promise<T> {
      const run = queue.then(async () => {
        const wait = nextSlot - now();
        if (wait > 0) await sleep(wait);
        nextSlot = now() + options.minIntervalMs;
      });
      queue = run.catch(() => undefined);
      return run.then(task);
    },
  };
}
