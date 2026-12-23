/**
 * A short CPU timing (M7b-T10): the same fixed piece of float work, run in a few slices with a
 * yield between them, so the page never freezes (each slice is a few ms) and no memory is
 * allocated beyond two small arrays. No download, no microphone, no WASM build of its own.
 * The result is a coarse slowdown against the reference machine of ADR-0008, nothing more.
 */
const SIZE = 2048;
const ROUNDS = 1000;

/** One slice of work: ~2M multiply-adds over two small Float32Arrays (like a tiny matmul). */
export function cpuSlice(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  for (let round = 0; round < ROUNDS; round += 1) {
    let acc = 0;
    for (let i = 0; i < SIZE; i += 1) acc += (a[i] ?? 0) * (b[(i + round) % SIZE] ?? 0);
    sum += acc;
  }
  return sum;
}

export interface CpuTimingDeps {
  now(): number;
  /** Lets the page breathe between slices (idle callback or a 0 ms timer). */
  yieldToPage(): Promise<void>;
  slice(): void;
}

export interface CpuTimingOptions {
  /** Stop after this many slices, or once this much time was spent in slices. */
  readonly maxSlices: number;
  readonly budgetMs: number;
}

const DEFAULTS: CpuTimingOptions = { maxSlices: 24, budgetMs: 150 };

/**
 * Fastest slice in ms, undefined if none ran. The fastest, not the median: the first slices run
 * before the JIT optimised the loop (2–3× slower), and the page or the OS can only make a slice
 * slower, never faster.
 */
export async function timeCpu(
  deps: CpuTimingDeps,
  options: CpuTimingOptions = DEFAULTS,
): Promise<number | undefined> {
  const times: number[] = [];
  let spent = 0;
  while (times.length < options.maxSlices && spent < options.budgetMs) {
    await deps.yieldToPage();
    const started = deps.now();
    deps.slice();
    const ms = deps.now() - started;
    times.push(ms);
    spent += ms;
  }
  return times.length > 0 ? Math.min(...times) : undefined;
}

type IdleWindow = {
  requestIdleCallback?: (run: () => void, options?: { timeout: number }) => void;
};

let once: Promise<number | undefined> | undefined;

/** The browser's timing, once per page: slices between idle moments (Safari: 0 ms timer). */
export function browserCpuTiming(): Promise<number | undefined> {
  once ??= runBrowserTiming().catch(() => undefined);
  return once;
}

function runBrowserTiming(): Promise<number | undefined> {
  const a = new Float32Array(SIZE).map((_, i) => (i % 7) / 7);
  const b = new Float32Array(SIZE).map((_, i) => (i % 5) / 5);
  const idle = (window as IdleWindow).requestIdleCallback;
  let sink = 0;
  return timeCpu({
    now: () => performance.now(),
    yieldToPage: () =>
      new Promise((resolve) =>
        idle ? idle(() => resolve(), { timeout: 200 }) : setTimeout(resolve, 0),
      ),
    slice: () => {
      sink += cpuSlice(a, b);
    },
  }).finally(() => sink); // keeps the work from being optimised away
}
