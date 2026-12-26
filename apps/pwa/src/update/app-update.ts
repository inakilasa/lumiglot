import { registerSW } from "virtual:pwa-register";

/**
 * A new version waits until the person asks for it or every window of the app is closed: the
 * page never reloads by itself, because a film may be open. Meanwhile the old service worker
 * keeps serving the old files, so screens that load on demand still open.
 */
let ready = false;
let apply: () => void = () => undefined;
const listeners = new Set<() => void>();

export function startAppUpdates(): void {
  const update = registerSW({
    immediate: true,
    onNeedRefresh: () => {
      ready = true;
      for (const listener of listeners) listener();
    },
  });
  apply = () => void update(true);
}

export const updateReady = (): boolean => ready;
export const applyUpdate = (): void => apply();
export function onUpdateReady(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
