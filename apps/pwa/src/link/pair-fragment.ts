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

/**
 * If the page was opened with a pairing link, removes the fragment from the address bar at
 * once (`replaceState` rewrites the current history entry, so Back cannot bring it back) and
 * keeps it in memory only, until the pairing screen takes it. Never logged, never stored.
 */
export function takePairFragment(location: LocationLike, history: HistoryLike): boolean {
  if (!location.hash.startsWith(PAIR_FRAGMENT_PREFIX)) return false;
  pending = location.hash;
  history.replaceState(history.state, "", `${location.pathname}${location.search}`);
  return true;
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
