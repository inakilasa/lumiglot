import type { StoredTrack } from "@lumiglot/core";
import { useEffect, useRef, useState } from "react";
import type { PlayerClock } from "../player/useClock";
import type { LinkService } from "./link-service";
import { useLinkSnapshot } from "./useLinkService";
import { wireCues } from "./wire-cues";

/** A TV cannot be controlled from here: no play, pause or seek (so no dead buttons either). */
const NO_CONTROLS = { play: false, pause: false, seek: false };

/**
 * A paired phone with a film open and a known position owns film time (M7c-T5): the screens
 * follow it. Its own play/pause, nudges, syncs and jumps are clock changes that reach the
 * screens through `observe()`. Does nothing for a device that never linked.
 */
export function useLinkSource(
  service: LinkService | null,
  track: StoredTrack | null,
  clock: PlayerClock,
  held: boolean,
): { cuesRefused: boolean } {
  const [refused, setRefused] = useState<string | null>(null);
  const snapshot = useLinkSnapshot(service);
  // A new connection changes the snapshot (its epoch), so the device read here is never stale.
  const device = snapshot ? service?.device : null;
  const trackRef = useRef(track);
  trackRef.current = track;
  const known = clock.known;
  const trackId = known && track ? track.id.slice(0, 64) : null;

  // Keyed on the film's id, not the track object: a re-render must never restart the election.
  useEffect(() => {
    const film = trackRef.current;
    if (!device || !film || trackId === null) return;
    device.claimSource();
    device.peer.setRoles(["source", "remote"]);
    // Too large to send: the screens are told so, and so is this phone's player.
    setRefused(device.provideCues(trackId, wireCues(film)) ? null : trackId);
    return () => {
      device.peer.setRoles([]);
      void device.releaseSource();
    };
  }, [device, trackId]);

  const { timeMs, running } = clock;
  useEffect(() => {
    if (!device?.election.isSelf || !track || trackId === null) return;
    const ref = {
      id: trackId.slice(0, 64),
      title: (track.title ?? "").slice(0, 200),
      lang: track.lang,
    };
    device.observe({ positionMs: timeMs, rate: 1, playing: running }, NO_CONTROLS, ref, held);
  }, [device, track, trackId, timeMs, running, held]);

  return { cuesRefused: refused !== null && refused === trackId };
}
