import type { Cue } from "@lumiglot/core";
import { describe, expect, it, vi } from "vitest";
import type { AdapterSession } from "../services/adapter";
import { clampSeek, createLinkFeed } from "./link-feed";

function fakeSession(over: Partial<AdapterSession> = {}): AdapterSession {
  const cues: Cue[] = [{ id: "1", startMs: 0, endMs: 2_000, text: "Hi" }];
  return {
    id: "test",
    capabilities: { pause: true, seek: true },
    timeMs: () => 5_000,
    playing: () => true,
    videoElement: () => null,
    videoRect: () => null,
    cues: () => cues,
    language: () => "en",
    title: () => "Film",
    pause: vi.fn(),
    play: vi.fn(),
    seek: vi.fn(),
    onChange: () => () => undefined,
    dispose: () => undefined,
    ...over,
  };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("clampSeek", () => {
  it("keeps a seek inside the film", () => {
    expect(clampSeek(-5, 100)).toBe(0);
    expect(clampSeek(200_000, 100)).toBe(100_000);
    expect(clampSeek(50_000, Number.NaN)).toBe(50_000);
  });
});

describe("createLinkFeed", () => {
  it("sends nothing until the tab is shared, then the track and the state", async () => {
    const sent: unknown[] = [];
    const send = vi.fn(async (message: unknown) => {
      sent.push(message);
      return { on: false };
    });
    const feed = createLinkFeed(fakeSession(), send);
    await settle();
    expect(sent).toEqual([{ type: "link-feed-hello" }]);
    feed.handle({ type: "link-share", on: true }, () => undefined);
    expect(sent.map((m) => (m as { type: string }).type)).toEqual([
      "link-feed-hello",
      "link-track",
      "link-state",
    ]);
    expect(sent[2]).toMatchObject({
      positionMs: 5_000,
      playing: true,
      caps: { play: true, seek: true },
    });
    feed.dispose();
  });

  it("applies commands only while shared, and refuses what is not a command", async () => {
    const session = fakeSession();
    const feed = createLinkFeed(session, async () => ({ on: true }));
    await settle();
    feed.handle({ type: "link-command", kind: "pause" }, () => undefined);
    feed.handle({ type: "link-command", kind: "seek", positionMs: 90_000 }, () => undefined);
    expect(session.pause).toHaveBeenCalledTimes(1);
    expect(session.seek).toHaveBeenCalledWith(90_000);
    expect(feed.handle({ type: "link-command", kind: "navigate", url: "x" }, () => undefined)).toBe(
      false,
    );
    feed.handle({ type: "link-share", on: false }, () => undefined);
    feed.handle({ type: "link-command", kind: "play" }, () => undefined);
    expect(session.play).not.toHaveBeenCalled();
    feed.dispose();
  });

  it("does not seek when the adapter cannot", async () => {
    const session = fakeSession({ capabilities: { pause: true, seek: false } });
    const feed = createLinkFeed(session, async () => ({ on: true }));
    await settle();
    feed.handle({ type: "link-command", kind: "seek", positionMs: 1 }, () => undefined);
    expect(session.seek).not.toHaveBeenCalled();
    feed.dispose();
  });
});
