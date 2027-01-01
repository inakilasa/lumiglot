const MAX_MS = 600_000;

/** The adjustment that makes a line, now at `lineMs`, be said at `saidMs`. */
export const offsetFrom = (currentMs: number, lineMs: number, saidMs: number): number =>
  Math.max(-MAX_MS, Math.min(MAX_MS, Math.round(currentMs + saidMs - lineMs)));
