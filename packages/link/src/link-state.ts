/**
 * Link lifecycle as a pure state machine. Linking is optional: in `alone` and `standalone`
 * the device works fully by itself (own clock, words, saving). Losing the link never stops
 * anything; it only changes where film time comes from.
 *
 *   alone ──pair──▶ connecting ──peer-live──▶ linked
 *                                             │  ▲
 *          transport-closed / peers-gone /    │  │ peer-live
 *          suspend                            ▼  │
 *                                         standalone ──transport-open──▶ rejoining
 *   any ──unlink──▶ alone
 */
export type LinkPhase = "alone" | "connecting" | "linked" | "standalone" | "rejoining";
export type StandaloneReason = "network" | "peers-gone" | "suspended";

export interface LinkState {
  phase: LinkPhase;
  transportUp: boolean;
  /** Failed connection attempts since the link last held (drives the backoff). */
  attempt: number;
  reason: StandaloneReason | null;
}

export type LinkEvent =
  | { type: "pair" }
  | { type: "unlink" }
  | { type: "transport-open" }
  | { type: "transport-closed" }
  | { type: "peer-live" }
  | { type: "peers-gone" }
  | { type: "suspend" }
  | { type: "resume" };

/**
 * What the caller must do. `resync` = forget the clock offset, say hello, ping, ask for the
 * current anchor; never replay commands queued before the loss (there are none: commands are
 * not queued).
 */
export type LinkEffect = "connect" | "retry-later" | "disconnect" | "resync";

export const INITIAL_LINK: LinkState = {
  phase: "alone",
  transportUp: false,
  attempt: 0,
  reason: null,
};

export function linkStep(
  state: LinkState,
  event: LinkEvent,
): { state: LinkState; effects: LinkEffect[] } {
  if (event.type === "unlink") return { state: INITIAL_LINK, effects: ["disconnect"] };
  if (state.phase === "alone") {
    return event.type === "pair"
      ? { state: { ...state, phase: "connecting" }, effects: ["connect"] }
      : { state, effects: [] };
  }
  switch (event.type) {
    case "transport-open":
      return opened(state);
    case "transport-closed":
      return closed(state);
    case "peer-live":
      return state.transportUp && state.phase !== "linked"
        ? { state: { ...state, phase: "linked", attempt: 0, reason: null }, effects: [] }
        : { state, effects: [] };
    case "peers-gone":
      return state.phase === "linked"
        ? { state: { ...state, phase: "standalone", reason: "peers-gone" }, effects: [] }
        : { state, effects: [] };
    case "suspend":
      return {
        state: { ...state, phase: "standalone", transportUp: false, reason: "suspended" },
        effects: ["disconnect"],
      };
    case "resume":
      if (state.transportUp) return { state, effects: [] };
      return { state: { ...state, reason: woke(state.reason) }, effects: ["connect"] };
    default:
      return { state, effects: [] };
  }
}

function woke(reason: StandaloneReason | null): StandaloneReason | null {
  return reason === "suspended" ? "network" : reason;
}

function opened(state: LinkState): { state: LinkState; effects: LinkEffect[] } {
  const phase: LinkPhase = state.phase === "connecting" ? "connecting" : "rejoining";
  return { state: { ...state, phase, transportUp: true }, effects: ["resync"] };
}

function closed(state: LinkState): { state: LinkState; effects: LinkEffect[] } {
  const phase: LinkPhase = state.phase === "connecting" ? "connecting" : "standalone";
  const keep = state.reason === "suspended";
  const reason = phase === "standalone" ? (keep ? "suspended" : "network") : null;
  return {
    state: { ...state, phase, transportUp: false, attempt: state.attempt + 1, reason },
    // While the page is hidden nothing reconnects; `resume` does it at once.
    effects: keep ? [] : ["retry-later"],
  };
}

/** True when the device must take film time from its own clock (no live source link). */
export function runsOnOwnClock(state: LinkState): boolean {
  return state.phase !== "linked";
}
