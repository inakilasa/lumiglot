import type {
  AnchorMessage,
  Capabilities,
  LinkDevice,
  LinkFacts,
  LinkPhase,
  Role,
  TrackRef,
} from "@lumiglot/link";
import type { KnownDevice } from "./link-store";

/** A device we ping has not answered this long (M7c-T8): do not claim the link works. */
export const QUIET_MS = 15_000;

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

/**
 * The source as a remote sees it (M8-T5a): what it can be told to do, whether it plays, and whether
 * words are saved here. A browser tab shows its own subtitles (role "screen") and no phone is its
 * remote, so this device saves the words; a phone that listens to a TV is itself the remote.
 */
export interface RemoteView {
  caps: Capabilities;
  playing: boolean;
  saveHere: boolean;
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
  /** Null while no other device is the source, or it sent nothing yet. */
  remote: RemoteView | null;
  /** The source (current or gone quiet) is a browser tab, not a phone (M8-T5a): notices say so. */
  sourceTab: boolean;
  /** Linked, but a device we ping has not answered for QUIET_MS: shown as still waiting. */
  quiet: boolean;
}

/** A device is there and answers: the only case shown as «connected». */
export const isFollowed = (snapshot: LinkSnapshot): boolean =>
  snapshot.phase === "linked" && !snapshot.quiet && snapshot.devices.some((d) => d.connected);

export interface SnapshotInput {
  phase: LinkPhase | null;
  transportUp: boolean;
  epoch: number;
  facts: LinkFacts | null;
  film: TrackRef | null;
  sourceAnchor: AnchorMessage | null;
  sourceRoles: readonly Role[];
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
    remote: remoteView(source, i.sourceAnchor, i.sourceRoles),
    sourceTab: isTab(i.sourceRoles),
    quiet: (i.facts?.unansweredMs ?? 0) >= QUIET_MS,
  };
}

const isTab = (roles: readonly Role[]) => roles.includes("screen") && !roles.includes("remote");

function remoteView(
  source: LinkSnapshot["source"],
  anchor: AnchorMessage | null,
  roles: readonly Role[],
): RemoteView | null {
  if (source !== "peer" || !anchor) return null;
  return { caps: { ...anchor.caps }, playing: anchor.playing, saveHere: isTab(roles) };
}

/** The roles the current source said it has in its hello (informative, ADR-0009 §1). */
export function sourceRolesOf(device: LinkDevice | null): readonly Role[] {
  const status = device?.election.status;
  if (status?.kind !== "peer" && status?.kind !== "lost") return [];
  const id = status.claim.deviceId;
  return device?.peer.peers.list().find((peer) => peer.deviceId === id)?.roles ?? [];
}
