import type { OffsetEstimate } from "./clock-offset.js";

/** Numbers and words only (no secret, room, title or subtitle text): safe to copy into a report. */
export interface LinkFacts {
  phase: string;
  role: "source" | "follower" | "none";
  source: "self" | "peer" | "lost" | "none";
  screen: boolean;
  held: boolean;
  offsetMs: number | null;
  uncertaintyMs: number | null;
  lastCorrection: { errorMs: number; snapped: boolean; agoMs: number } | null;
  /** How long a device we ping has not answered since it became live (0 = all answered). */
  unansweredMs: number;
}

export function linkFacts(input: {
  phase: string;
  self: boolean;
  status: string;
  screen: boolean;
  held: boolean;
  offset: OffsetEstimate | null;
  correction: { errorMs: number; snapped: boolean; at: number } | null;
  unansweredMs: number;
  now: number;
}): LinkFacts {
  const follows = input.status === "peer" || input.status === "lost";
  const source = input.self ? "self" : input.status === "lost" ? "lost" : follows ? "peer" : "none";
  const { offset, correction } = input;
  return {
    phase: input.phase,
    role: input.self ? "source" : follows ? "follower" : "none",
    source,
    screen: input.screen,
    held: input.held,
    offsetMs: offset ? Math.round(offset.offsetMs) : null,
    uncertaintyMs: offset ? Math.round(offset.uncertaintyMs) : null,
    lastCorrection: correction && {
      errorMs: correction.errorMs,
      snapped: correction.snapped,
      agoMs: Math.max(0, input.now - correction.at),
    },
    unansweredMs: Math.round(input.unansweredMs),
  };
}

/** The report lines (English, for the maintainer): never a secret, room id or subtitle text. */
export function formatLinkFacts(f: LinkFacts): string[] {
  const correction = f.lastCorrection
    ? `${f.lastCorrection.errorMs} ms ${f.lastCorrection.snapped ? "jump" : "glide"}, ${Math.round(f.lastCorrection.agoMs / 1000)} s ago`
    : "none";
  return [
    `link.state: ${f.phase}`,
    `link.role: ${f.role}${f.screen ? " (screen)" : ""}`,
    `link.source: ${f.source}${f.held ? " (held)" : ""}`,
    `link.offsetMs: ${f.offsetMs ?? "unknown"} ± ${f.uncertaintyMs ?? "?"}`,
    `link.lastCorrection: ${correction}`,
    `link.unansweredMs: ${f.unansweredMs}`,
  ];
}
