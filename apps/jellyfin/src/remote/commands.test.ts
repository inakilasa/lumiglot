import { describe, expect, it, vi } from "vitest";
import type { Screen } from "../shared/schemas";
import type { Server } from "../shared/server";
import { isBehind, modeOf, needsRestart, setMode } from "./commands";

const screen: Screen = {
  id: "s1",
  device: "TV",
  app: "Android TV",
  itemId: "film",
  title: "Film",
  lang: "en",
  positionMs: 0,
  durationMs: 1,
  paused: false,
  canSeek: true,
  canControl: true,
  hasLayer: false,
  painting: false,
  audioPlace: 1,
  tracksReady: true,
  edition: "",
  offsetMs: 0,
};

function fakeServer(tracks: object) {
  const send = vi.fn(async (_path: string, _body?: unknown) => undefined);
  const post = vi.fn(async () => tracks);
  return { send, server: { send, post } as unknown as Server };
}

describe("setMode", () => {
  it("draws on the layer where there is one", async () => {
    const { send, server } = fakeServer({});
    await setMode(server, { ...screen, hasLayer: true }, "dual", () => 0);
    expect(send).toHaveBeenCalledWith("Lumiglot/Screens/s1/View", { mode: "dual" });
  });

  it("switches the track when the film already has it", async () => {
    const { send, server } = fakeServer({});
    const ready = { ...screen, dualTrack: 4 };
    expect(needsRestart(ready, "dual")).toBe(false);
    await setMode(server, ready, "dual", () => 0);
    expect(send.mock.calls).toEqual([["Lumiglot/Screens/s1/View", { mode: "dual" }]]);
  });

  it("opens the film again where it was, with the same audio, when the track is new", async () => {
    const { send, server } = fakeServer({ dual: 0, words: 1, audio: [3, 5] });
    expect(await setMode(server, screen, "words", () => 61_000)).toBe("done");
    const url = new URL(send.mock.calls[0]?.[0] ?? "", "http://x");
    expect(url.pathname).toBe("/Sessions/s1/Playing");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      playCommand: "PlayNow",
      itemIds: "film",
      mediaSourceId: "film",
      startPositionTicks: "610000000",
      subtitleStreamIndex: "1",
      audioStreamIndex: "5",
    });
    // Some apps open it with other subtitles: the server keeps telling them.
    expect(send.mock.calls[1]).toEqual(["Lumiglot/Screens/s1/View", { mode: "words" }]);
  });

  it("leaves the film alone when that kind cannot be made", async () => {
    const { send, server } = fakeServer({ words: 1, audio: [] });
    expect(await setMode(server, screen, "dual", () => 0)).toBe("noKind");
    expect(send).not.toHaveBeenCalled();
  });
});

describe("isBehind", () => {
  const shown = { ...screen, originalTrack: 0, dualTrack: 1, wordsTrack: 2, subtitle: 1 };

  it("is a TV showing our lines made from subtitles that were changed since", () => {
    expect(isBehind(shown)).toBe(false);
    expect(isBehind({ ...shown, tracksReady: false })).toBe(true);
    expect(needsRestart({ ...shown, tracksReady: false }, "original")).toBe(true);
  });

  it("is not a TV with the layer, without subtitles or with its own", () => {
    for (const other of [{ hasLayer: true }, { subtitle: -1 }, { subtitle: 9 }]) {
      expect(isBehind({ ...shown, tracksReady: false, ...other })).toBe(false);
    }
  });
});

describe("modeOf", () => {
  it("tells our tracks from the film's own", () => {
    const tracks = { ...screen, dualTrack: 0, wordsTrack: 1, originalTrack: 3 };
    expect([-1, 0, 1, 2, 3].map((subtitle) => modeOf({ ...tracks, subtitle }))).toEqual([
      "off",
      "dual",
      "words",
      null,
      "original",
    ]);
  });
});
