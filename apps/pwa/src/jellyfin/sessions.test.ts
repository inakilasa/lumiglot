import { describe, expect, it } from "vitest";
import { parseServerTime, parseSessions } from "./server-schemas";
import { itemTitle, playingSessions } from "./sessions";

const me = "0123456789abcdef0123456789abcdef";
const raw = (over: Record<string, unknown>) => ({
  Id: "s1",
  UserId: me,
  DeviceName: "Salón",
  Client: "Jellyfin Android TV",
  SupportsMediaControl: true,
  LastPlaybackCheckIn: "2026-12-25T10:21:30.0816043Z",
  NowPlayingItem: {
    Id: "aa11",
    Type: "Episode",
    Name: "Pilot",
    SeriesName: "Show",
    ParentIndexNumber: 1,
    IndexNumber: 2,
    ProviderIds: { Tmdb: "123", Imdb: "tt0123456" },
  },
  PlayState: { PositionTicks: 600_000_000, IsPaused: false, CanSeek: true },
  ...over,
});

describe("playingSessions", () => {
  it("keeps only this user's sessions playing video, with ids and position", () => {
    const list = parseSessions([
      raw({}),
      raw({ Id: "other", UserId: "ffffffffffffffffffffffffffffffff" }),
      raw({ Id: "nobody", UserId: undefined }),
      raw({ Id: "music", NowPlayingItem: { Id: "b", Type: "Audio", Name: "Song" } }),
      raw({ Id: "idle", NowPlayingItem: undefined }),
      { Id: "../bad" },
      "junk",
    ]);
    const sessions = playingSessions(list ?? [], "01234567-89ab-cdef-0123-456789abcdef");
    expect(sessions.map((s) => s.id)).toEqual(["s1"]);
    expect(sessions[0]).toMatchObject({
      positionMs: 60_000,
      paused: false,
      controllable: true,
      item: { kind: "episode", season: 1, episode: 2, tmdbId: "123", imdbId: "tt0123456" },
    });
    const [first] = sessions;
    if (!first) throw new Error("no session");
    expect(itemTitle(first.item)).toBe("Show · S01E02 · Pilot");
  });

  it("caps text and the number of sessions and refuses a non-list", () => {
    expect(parseSessions({})).toBeNull();
    expect(parseSessions(Array.from({ length: 80 }, () => raw({})))).toHaveLength(50);
    const [long] = parseSessions([raw({ DeviceName: "x".repeat(500) })]) ?? [];
    expect(long?.DeviceName).toHaveLength(60);
  });

  it("reads Jellyfin timestamps with 7 decimals", () => {
    expect(parseServerTime("2026-12-25T10:21:30.0816043Z")).toBeCloseTo(
      Date.UTC(2026, 11, 25, 10, 21, 30, 81) + 0.6043,
      3,
    );
    expect(parseServerTime("2026-12-25T10:21:30Z")).toBe(Date.UTC(2026, 11, 25, 10, 21, 30));
    expect(parseServerTime("yesterday")).toBeNull();
  });
});
