// "Only the latest run counts" (M7d-T1): starting a run ends the previous one, so a slow answer
// for the film the learner already left can never be shown or saved.
export interface Run {
  signal: AbortSignal;
  isCurrent: () => boolean;
}

export function createRunner() {
  let id = 0;
  let controller = new AbortController();
  return {
    start(): Run {
      controller.abort();
      id += 1;
      controller = new AbortController();
      const mine = id;
      const own = controller;
      return { signal: own.signal, isCurrent: () => mine === id && !own.signal.aborted };
    },
    cancel(): void {
      controller.abort();
      id += 1;
    },
  };
}

export function deferred<T>() {
  let resolve: (value: T) => void = () => undefined;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
