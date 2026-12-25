import { describe, expect, it } from "vitest";
import { VideoClock, type VideoState } from "./video-clock";

const playing = (seconds: number): VideoState => ({
  currentTime: seconds,
  paused: false,
  seeking: false,
  ended: false,
  playbackRate: 1,
});

describe("VideoClock", () => {
  it("maps wall time to video time while playing, despite jitter", () => {
    const clock = new VideoClock();
    for (let i = 0; i <= 20; i++)
      clock.sample(1_000 + i * 100, playing(50 + i * 0.1 - (i % 2) * 0.02));
    expect(clock.toVideo(2_000)).toBe(51_000);
    expect(clock.toVideo(900)).toBeNull(); // before anything was seen
  });

  it("has no answer during a pause, another speed or a seek, and starts again after a jump", () => {
    const clock = new VideoClock();
    clock.sample(0, playing(10));
    clock.sample(100, playing(10.1));
    clock.sample(200, { ...playing(10.2), paused: true });
    expect(clock.waiting).toBe("paused");
    clock.sample(5_000, { ...playing(10.2), playbackRate: 1.5 });
    expect(clock.waiting).toBe("rate");
    expect(clock.toVideo(3_000)).toBeNull();
    clock.sample(6_000, playing(100));
    clock.sample(6_100, playing(100.1));
    expect(clock.toVideo(6_050)).toBe(100_050);
    expect(clock.toVideo(50)).toBe(10_050);
  });

  it("after a seek between two samples, the old offset reaches no frame past its last sample", () => {
    const clock = new VideoClock();
    clock.sample(0, playing(10));
    clock.sample(250, playing(10.25));
    // A seek to 100 s happened somewhere after 250 ms; the next sample sees it at 500 ms.
    clock.sample(500, playing(100));
    clock.sample(750, playing(100.25));
    expect(clock.toVideo(250)).toBe(10_250);
    expect(clock.toVideo(400)).toBeNull(); // before or after the seek: unknown, dropped
    expect(clock.toVideo(600)).toBe(100_100);
  });
});
