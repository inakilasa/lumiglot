// Runs before the app renders and stays in the main bundle: no imports, a few lines.

/** A pairing link's fragment: `#link=1&k=<secret>&c=<check>` (ADR-0009 §5, M7c-T4). */
export const PAIR_FRAGMENT_PREFIX = "#link=";

export interface LocationLike {
  readonly hash: string;
  readonly pathname: string;
  readonly search: string;
}

export interface HistoryLike {
  readonly state: unknown;
  replaceState(data: unknown, unused: string, url: string): void;
}

let pending: string | null = null;
const listeners = new Set<() => void>();

/**
 * If the page was opened with a pairing link, removes the fragment from the address bar at
 * once (`replaceState` rewrites the current history entry, so Back cannot bring it back) and
 * keeps it in memory only, until the pairing screen takes it. Never logged, never stored.
 */
export function takePairFragment(location: LocationLike, history: HistoryLike): boolean {
  if (!location.hash.startsWith(PAIR_FRAGMENT_PREFIX)) return false;
  pending = location.hash;
  history.replaceState(history.state, "", `${location.pathname}${location.search}`);
  for (const listener of listeners) listener();
  return true;
}

/** Told whenever a pairing link arrives (also while the app is already open). */
export function subscribePairFragment(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * A link opened while the app is already open in this tab only changes the fragment (no
 * reload): take it from `hashchange` too, so it never stays in the address bar.
 */
export function watchPairFragments(target: {
  location: LocationLike;
  history: HistoryLike;
  addEventListener(type: "hashchange", listener: () => void): void;
}): void {
  takePairFragment(target.location, target.history);
  target.addEventListener("hashchange", () => takePairFragment(target.location, target.history));
}

/** The fragment taken at start-up, once: later calls return null. */
export function consumePairFragment(): string | null {
  const taken = pending;
  pending = null;
  return taken;
}

export function hasPendingPairFragment(): boolean {
  return pending !== null;
}
