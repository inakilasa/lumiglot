/** Events `SyncEngine.locate` races on: the next audio chunk, an abort or the budget. */
export type StopEvent = { kind: "abort" } | { kind: "budget" };

export function chunkEvent(
  next: Promise<IteratorResult<Float32Array>>,
): Promise<{ kind: "chunk"; chunk: IteratorResult<Float32Array> }> {
  return next.then((chunk) => ({ kind: "chunk", chunk }));
}

/**
 * Settles (never rejects) when `signal` aborts or the wall-clock budget runs out, even if no
 * audio arrives (a stalled mic, a hung transcriber). `dispose` clears the timer and listener.
 */
export function stopEvents(
  signal: AbortSignal | undefined,
  budgetMs: number,
): { event: Promise<StopEvent>; dispose: () => void } {
  let onAbort: () => void = () => undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const event = new Promise<StopEvent>((resolve) => {
    onAbort = () => resolve({ kind: "abort" });
    signal?.addEventListener("abort", onAbort, { once: true });
    timer = setTimeout(() => resolve({ kind: "budget" }), budgetMs);
  });
  const dispose = () => {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  };
  return { event, dispose };
}
