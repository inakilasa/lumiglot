import { describe, expect, it } from "vitest";
import { chooseVideo, visibleArea } from "./generic-video";

const big = { area: 800 * 450, playing: false };
const small = { area: 100 * 60, playing: true };

describe("chooseVideo", () => {
  it("ignores thumbnails and takes the biggest", () => {
    expect(chooseVideo([{ video: "thumb", facts: small }], null)).toBeNull();
    const items = [
      { video: "a", facts: { area: 400 * 225, playing: false } },
      { video: "b", facts: big },
    ];
    expect(chooseVideo(items, null)).toBe("b");
  });

  it("a playing video beats a bigger paused one", () => {
    const items = [
      { video: "paused", facts: big },
      { video: "playing", facts: { area: 500 * 280, playing: true } },
    ];
    expect(chooseVideo(items, null)).toBe("playing");
  });

  it("keeps the current one while nothing else plays, follows a swap to a playing one", () => {
    const current = { video: "current", facts: { area: 400 * 225, playing: false } };
    const items = [current, { video: "other", facts: big }];
    expect(chooseVideo(items, "current")).toBe("current");
    const swapped = [current, { video: "other", facts: { ...big, playing: true } }];
    expect(chooseVideo(swapped, "current")).toBe("other");
  });

  it("a paused film stays the film next to a smaller playing preview", () => {
    const items = [
      { video: "film", facts: big },
      { video: "trailer", facts: { area: 300 * 170, playing: true } },
    ];
    expect(chooseVideo(items, "film")).toBe("film");
  });

  it("drops a video that left the page", () => {
    expect(chooseVideo([{ video: "new", facts: big }], "gone")).toBe("new");
  });
});

describe("visibleArea", () => {
  it("cuts by the window", () => {
    expect(
      visibleArea({ left: -100, top: 0, width: 300, height: 100 }, { width: 150, height: 50 }),
    ).toBe(150 * 50);
    expect(
      visibleArea({ left: 500, top: 0, width: 10, height: 10 }, { width: 100, height: 100 }),
    ).toBe(0);
  });
});
