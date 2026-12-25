import { describe, expect, it } from "vitest";
import type { JellyfinApi } from "./api";
import { JellyfinError } from "./api";
import { commandCaps, FollowLoop, type FollowView } from "./follow-loop";
import type { RawSession } from "./server-schemas";

const me = "0123456789abcdef0123456789abcdef";

/** A fake server: one session whose state the test (or a command) changes. */
function fakeServer(obeys: boolean) {
  const state = {
    positionTicks: 600_000_000,
    paused: false,
    checkIn: "2026-12-25T10:00:00Z",
    present: true,
  };
  const commands: string[] = [];
  let failNext: JellyfinError | null = null;
  const session = (): RawSession => ({
    Id: "s1",
    UserId: me,
    DeviceName: "TV",
    Client: "Web",
    SupportsMediaControl: true,
    LastPlaybackCheckIn: state.checkIn,
    NowPlayingItem: { Id: "i1", Type: "Movie", Name: "Film" },
    PlayState: { PositionTicks: state.positionTicks, IsPaused: state.paused, CanSeek: true },
  });
  const api = {
    sessions: async () => {
      if (failNext) {
        const error = failNext;
        failNext = null;
        throw error;
      }
      return state.present ? [session()] : [];
    },
    timeSample: async () => {
      throw new JellyfinError("not-found");
    },
    command: async (_id: string, command: string, ticks?: number) => {
      commands.push(ticks === undefined ? command : `${command}:${ticks}`);
      if (!obeys) return;
      if (command === "Pause") state.paused = true;
      if (command === "Unpause") state.paused = false;
      if (command === "Seek" && ticks !== undefined) state.positionTicks = ticks;
    },
  } as unknown as JellyfinApi;
  return {
    api,
    state,
    commands,
    fail: (e: JellyfinError) => {
      failNext = e;
    },
  };
}

function harness(obeys = true) {
  const server = fakeServer(obeys);
  let now = 1_000_000;
  let due: { run: () => void; at: number } | null = null;
  const views: FollowView[] = [];
  const loop = new FollowLoop(server.api, me, "s1", {
    now: () => now,
    visible: () => true,
    onChange: (view) => views.push(view),
    setTimer: (run, ms) => (due = { run, at: now + ms }),
    clearTimer: () => (due = null),
  });
  /** Runs the next poll (advancing the fake clock to it) and waits for it to finish. */
  const step = async () => {
    const next = due;
    if (!next) throw new Error("nothing scheduled");
    now = Math.max(now, next.at);
    due = null;
    next.run();
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
  };
  return {
    loop,
    server,
    views,
    step,
    scheduled: () => due,
  };
}

describe("FollowLoop", () => {
  it("follows the session and confirms an obeyed pause", async () => {
    const h = harness();
    h.loop.start();
    await h.step();
    expect(h.loop.view.status).toBe("following");
    expect(h.loop.view.anchor?.positionMs).toBe(60_000);
    expect(commandCaps(h.loop.view)).toEqual({ play: true, pause: true, seek: true });
    expect(await h.loop.command("pause")).toBe(true);
    await h.step();
    expect(h.loop.view.pending).toBeNull();
    expect(h.loop.view.anchor?.paused).toBe(true);
    expect(h.loop.view.notice).toBeNull();
    expect(h.server.commands).toEqual(["Pause"]);
  });

  it("says the TV refused when nothing changed within 5 s and stops offering it", async () => {
    const h = harness(false);
    h.loop.start();
    await h.step();
    await h.loop.command("seek", 300_000);
    expect(h.server.commands).toEqual(["Seek:3000000000"]);
    for (let i = 0; i < 6 && h.loop.view.pending; i += 1) await h.step();
    // A slow client gets a second chance: the first miss is only "not confirmed".
    expect(h.loop.view.notice).toBe("unconfirmed");
    expect(commandCaps(h.loop.view).seek).toBe(true);
    await h.loop.command("seek", 300_000);
    for (let i = 0; i < 6 && h.loop.view.pending; i += 1) await h.step();
    expect(h.loop.view.notice).toBe("refused");
    expect(commandCaps(h.loop.view).seek).toBe(false);
    expect(await h.loop.command("seek", 0)).toBe(false);
    expect(h.server.commands).toHaveLength(2);
  });

  it("confirms a seek the TV reports late, when the film has already moved on", async () => {
    const h = harness(false);
    h.loop.start();
    await h.step();
    await h.loop.command("seek", 300_000);
    for (let i = 0; i < 3; i += 1) await h.step();
    // 3.5 s after the command; the next poll (4.9 s) sees the film 4.5 s past the target.
    h.server.state.positionTicks = 3_045_000_000;
    for (let i = 0; i < 3 && h.loop.view.pending; i += 1) await h.step();
    expect(h.loop.view.pending).toBeNull();
    expect(h.loop.view.notice).toBeNull();
  });

  it("stops polling when the session is gone, and on a revoked token", async () => {
    const h = harness();
    h.loop.start();
    await h.step();
    h.server.state.present = false;
    await h.step();
    await h.step();
    expect(h.loop.view.status).toBe("ended");
    expect(h.scheduled()).toBeNull();
    h.server.state.present = true;
    h.loop.wake();
    await h.step();
    expect(h.loop.view.status).toBe("following");
    h.server.fail(new JellyfinError("unauthorized"));
    await h.step();
    expect(h.loop.view.status).toBe("signed-out");
    expect(h.scheduled()).toBeNull();
  });

  it("never reports after stop(), even for a poll already on its way", async () => {
    const h = harness();
    h.loop.start();
    await h.step();
    const seen = h.views.length;
    const pending = h.scheduled();
    h.loop.stop();
    pending?.run();
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
    expect(h.views).toHaveLength(seen);
  });

  it("backs off after network errors", async () => {
    const h = harness();
    h.loop.start();
    await h.step();
    h.server.fail(new JellyfinError("unreachable"));
    await h.step();
    expect(h.loop.view.status).toBe("trouble");
    const due = h.scheduled();
    expect(due).not.toBeNull();
  });
});
