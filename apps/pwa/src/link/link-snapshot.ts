import type { LinkFacts, LinkPhase, TrackRef } from "@lumiglot/link";
import type { KnownDevice } from "./link-store";

export type LinkProblem = "full" | "offline" | "network" | "other-tab" | null;

export interface LinkedDeviceView extends KnownDevice {
  connected: boolean;
}

/** The film a linked device is showing (from its anchor): what the banner offers a screen for. */
export interface LinkFilm {
  id: string;
  title: string;
  lang: string;
}

export interface LinkSnapshot {
  phase: LinkPhase;
  /** Counts connections: the app's hooks rebind when the device behind the service changed. */
  epoch: number;
  /** Who owns film time: this device, another one, one that went quiet, or nobody. */
  source: "self" | "peer" | "lost" | "none";
  /** True only when a source was there and has left (before that, nobody is "waiting"). */
  sourceLeft: boolean;
  /** What another device is showing, when it is (never when this device is the source). */
  film: LinkFilm | null;
  problem: LinkProblem;
  label: string;
  devices: LinkedDeviceView[];
}

export interface SnapshotInput {
  phase: LinkPhase | null;
  transportUp: boolean;
  epoch: number;
  facts: LinkFacts | null;
  film: TrackRef | null;
  sawSource: boolean;
  problem: LinkProblem;
  label: string;
  known: readonly KnownDevice[];
  live: ReadonlySet<string>;
}

export function computeSnapshot(i: SnapshotInput): LinkSnapshot {
  const devices = [...i.known]
    .sort((a, b) => b.lastSeen - a.lastSeen)
    .map((d) => ({ ...d, connected: i.live.has(d.id) }));
  const source = i.facts?.source ?? "none";
  const film = source !== "self" ? i.film : null;
  return {
    phase: i.phase ?? "connecting",
    epoch: i.epoch,
    source,
    sourceLeft: source === "none" && i.sawSource,
    film: film ? { id: film.id, title: film.title, lang: film.lang } : null,
    problem: i.transportUp ? null : i.problem,
    label: i.label,
    devices,
  };
}
