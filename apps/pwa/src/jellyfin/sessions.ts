// Which Jellyfin sessions the learner may follow (ADR-0017 §4): their own, playing a video.
import { parseServerTime, type RawSession } from "./server-schemas";

const VIDEO_TYPES = new Set(["Movie", "Episode", "Video"]);
const TICKS_PER_MS = 10_000;

export interface PlayingItem {
  id: string;
  kind: "movie" | "episode" | "video";
  name: string;
  seriesName?: string;
  season?: number;
  episode?: number;
  year?: number;
  tmdbId?: string;
  imdbId?: string;
}

export interface PlayingSession {
  id: string;
  device: string;
  client: string;
  item: PlayingItem;
  positionMs: number;
  paused: boolean;
  canSeek: boolean;
  /** The session takes Pause/Unpause/Seek (it still may ignore them: ADR-0017 §6). */
  controllable: boolean;
  /** Server time (epoch ms) of the client's last report, when known. */
  checkInMs: number | null;
}

const sameGuid = (a: string, b: string) =>
  a.replaceAll("-", "").toLowerCase() === b.replaceAll("-", "").toLowerCase();

function providerId(ids: Record<string, string> | undefined, key: string): string | undefined {
  if (!ids) return undefined;
  const found = Object.entries(ids).find(([name]) => name.toLowerCase() === key);
  return found?.[1];
}

function itemOf(raw: NonNullable<RawSession["NowPlayingItem"]>): PlayingItem | null {
  if (!VIDEO_TYPES.has(raw.Type)) return null;
  const kind = raw.Type === "Movie" ? "movie" : raw.Type === "Episode" ? "episode" : "video";
  const tmdbId = providerId(raw.ProviderIds, "tmdb");
  const imdbId = providerId(raw.ProviderIds, "imdb");
  return {
    id: raw.Id,
    kind,
    name: raw.Name ?? "",
    ...(raw.SeriesName ? { seriesName: raw.SeriesName } : {}),
    ...(raw.ParentIndexNumber === undefined ? {} : { season: raw.ParentIndexNumber }),
    ...(raw.IndexNumber === undefined ? {} : { episode: raw.IndexNumber }),
    ...(raw.ProductionYear === undefined ? {} : { year: raw.ProductionYear }),
    ...(tmdbId && /^[1-9]\d{0,9}$/.test(tmdbId) ? { tmdbId } : {}),
    ...(imdbId && /^tt\d{5,10}$/.test(imdbId) ? { imdbId } : {}),
  };
}

/** Sessions of `userId` that play a video now. Sessions of nobody or of others are never shown. */
export function playingSessions(raw: readonly RawSession[], userId: string): PlayingSession[] {
  return raw.flatMap((session) => {
    if (!session.UserId || !sameGuid(session.UserId, userId) || !session.NowPlayingItem) return [];
    const item = itemOf(session.NowPlayingItem);
    if (!item) return [];
    const play = session.PlayState ?? {};
    return [
      {
        id: session.Id,
        device: session.DeviceName ?? "",
        client: session.Client ?? "",
        item,
        positionMs: Math.round((play.PositionTicks ?? 0) / TICKS_PER_MS),
        paused: play.IsPaused ?? false,
        canSeek: play.CanSeek ?? false,
        controllable: session.SupportsMediaControl === true,
        checkInMs: session.LastPlaybackCheckIn
          ? parseServerTime(session.LastPlaybackCheckIn)
          : null,
      },
    ];
  });
}

/** "Series · S01E02 · Name", or the film's name and year. */
export function itemTitle(item: PlayingItem): string {
  if (item.kind !== "episode" || !item.seriesName) {
    return item.year ? `${item.name} (${item.year})` : item.name;
  }
  const pad = (n: number | undefined) => String(n ?? 0).padStart(2, "0");
  return `${item.seriesName} · S${pad(item.season)}E${pad(item.episode)} · ${item.name}`;
}
