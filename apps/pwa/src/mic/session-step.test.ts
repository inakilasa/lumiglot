import { describe, expect, it } from "vitest";
import { sessionStep, toEngineRejection } from "./mic-session";

// M7b-T5: during an "Identify again" search the clock is on hold until a new lock.
describe("sessionStep", () => {
  it("a search stays 'searching' (no clock) until it locks", () => {
    expect(sessionStep({ kind: "locating" }, true, false)).toEqual({ phase: "searching" });
    expect(sessionStep({ kind: "locating" }, false, false)).toEqual({ phase: "locating" });
    expect(
      sessionStep({ kind: "locked", via: "envelope", mediaTimeMs: 1_000 }, true, false),
    ).toEqual({ phase: "following", note: null });
    expect(sessionStep({ kind: "clock", mediaTimeMs: 1_000, running: true }, true, false)).toEqual({
      phase: "following",
      note: null,
      clock: { mediaTimeMs: 1_000, running: true },
    });
  });

  it("a search that ends without a lock says so; a first locate keeps its notes", () => {
    const stopped = (reason: "not-found" | "aborted" | "audio-ended") =>
      ({ kind: "stopped", reason }) as const;
    expect(sessionStep(stopped("not-found"), true, false).note).toBe("search-not-found");
    expect(sessionStep(stopped("not-found"), false, false).note).toBe("not-found");
    expect(sessionStep(stopped("aborted"), true, false).note).toBe("search-stopped");
    expect(sessionStep(stopped("aborted"), false, false).note).toBeNull();
    expect(sessionStep(stopped("aborted"), true, true).note).toBe("hidden");
    expect(sessionStep(stopped("audio-ended"), true, false).note).toBe("audio-ended");
    const failed = {
      kind: "stopped",
      reason: "error",
      error: new Error("no microphone"),
    } as const;
    expect(sessionStep(failed, true, false)).toEqual({ phase: "idle", note: "unavailable" });
  });
});

describe("toEngineRejection", () => {
  it("keeps the tap in wall time: a locked phone's paused performance clock cannot shrink it", () => {
    const rejection = { mediaTimeMs: 600_000, atWallMs: 1_000_000, playing: true };
    // 90 s of wall time later, while performance.now() only advanced 5 s (phone locked).
    expect(toEngineRejection(rejection, 5_000, 1_090_000)).toEqual({
      mediaTimeMs: 600_000,
      playing: true,
      atMs: -85_000,
    });
    // A wall clock set back never moves the tap into the future.
    expect(toEngineRejection(rejection, 5_000, 900_000).atMs).toBe(5_000);
  });
});
