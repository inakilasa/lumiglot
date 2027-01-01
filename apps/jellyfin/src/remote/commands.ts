// Orders for the screen. They go through Jellyfin's own remote control, so any of its apps that
// can be controlled works, and Jellyfin decides who may control what.
import { MODES, type Mode, type Screen, tracksSchema } from "../shared/schemas";
import type { Server } from "../shared/server";

const TICKS_PER_MS = 10_000;
/** Reading an episode's own subtitles and writing the new ones may take a while the first time. */
const PREPARE_MS = 180_000;

const ticks = (ms: number) => Math.max(0, Math.round(ms * TICKS_PER_MS));

export const playPause = (server: Server, screen: Screen, play: boolean) =>
  server.send(`Sessions/${screen.id}/Playing/${play ? "Unpause" : "Pause"}`);

export const seek = (server: Server, screen: Screen, ms: number) =>
  server.send(`Sessions/${screen.id}/Playing/Seek?seekPositionTicks=${ticks(ms)}`);

type VolumeOrder = "VolumeUp" | "VolumeDown";
export const volume = (server: Server, screen: Screen, order: VolumeOrder) =>
  server.send(`Sessions/${screen.id}/Command/${order}`);

/** Changes what a screen shows. The server tells the TVs without the layer, until they obey. */
export const setView = (
  server: Server,
  screen: Screen,
  view: { mode: Mode; word?: string; meaning?: string },
) => server.send(`Lumiglot/Screens/${screen.id}/View`, view);

/** Opens the film again where it was: a player only learns of new tracks when it starts. */
async function restartWithTrack(server: Server, screen: Screen, mode: Mode, ms: () => number) {
  const path = `Lumiglot/Films/${screen.itemId}/Tracks`;
  const tracks = await server.post(path, {}, tracksSchema, PREPARE_MS);
  const index = mode === "off" ? null : tracks[mode];
  if (index == null) return "noKind";
  const audio = tracks.audio[screen.audioPlace ?? -1];
  const query = new URLSearchParams({
    playCommand: "PlayNow",
    itemIds: screen.itemId,
    // Without it the server picks the subtitles by itself and forgets the ones asked for.
    mediaSourceId: screen.itemId.replaceAll("-", ""),
    startPositionTicks: String(ticks(ms())),
    subtitleStreamIndex: String(index),
    ...(audio === undefined ? {} : { audioStreamIndex: String(audio) }),
  });
  await server.send(`Sessions/${screen.id}/Playing?${query}`);
  // Some apps ignore the subtitles asked for here: the server sees to it from now on.
  await setView(server, screen, { mode });
  return "done";
}

const trackOf = (screen: Screen, mode: Mode) =>
  ({
    off: -1,
    original: screen.originalTrack,
    dual: screen.dualTrack,
    words: screen.wordsTrack,
  })[mode];

/** Whether changing to this mode has to open the film again on the TV. */
export const needsRestart = (screen: Screen, mode: Mode): boolean =>
  !screen.hasLayer && mode !== "off" && (trackOf(screen, mode) == null || !screen.tracksReady);

/** Whether the TV still shows lines made from other subtitles, or at other times. */
export const isBehind = (screen: Screen): boolean => {
  const mode = modeOf(screen);
  return mode !== null && needsRestart(screen, mode);
};

/** What the big screen shows: through the layer where there is one, else with subtitle tracks. */
export async function setMode(
  server: Server,
  screen: Screen,
  mode: Mode,
  ms: () => number,
): Promise<"done" | "noKind"> {
  if (needsRestart(screen, mode)) return restartWithTrack(server, screen, mode, ms);
  await setView(server, screen, { mode });
  return "done";
}

/** The mode a screen is in now; null when it shows subtitles that are not ours. */
export function modeOf(screen: Screen): Mode | null {
  if (screen.hasLayer) return screen.mode ?? "off";
  if (screen.subtitle == null || screen.subtitle < 0) return "off";
  return MODES.find((mode) => trackOf(screen, mode) === screen.subtitle) ?? null;
}
