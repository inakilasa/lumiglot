import { describe, expect, it, vi } from "vitest";
import { JellyfinError } from "./api";
import { ModeOnTv } from "./mode-on-tv";

function setUp(answer: () => Promise<void> = async () => undefined) {
  const screenMode = vi.fn(answer);
  return { screenMode, tv: new ModeOnTv({ screenMode }, "s1") };
}

describe("the chosen mode on the TV", () => {
  it("is told once per film and per choice, so the TV's own remote can change it", async () => {
    const { screenMode, tv } = setUp();
    tv.choose("words");
    await tv.playing("film");
    await tv.playing("film");
    expect(screenMode.mock.calls).toEqual([["s1", "words"]]);
    tv.choose("dual");
    await tv.playing("film");
    await tv.playing("next film");
    expect(screenMode.mock.calls.slice(1)).toEqual([
      ["s1", "dual"],
      ["s1", "dual"],
    ]);
  });

  it("is not told while the phone shows no film", async () => {
    const { screenMode, tv } = setUp();
    await tv.playing("film");
    expect(screenMode).not.toHaveBeenCalled();
  });

  it("is tried a few times for each film, and then the server is left alone", async () => {
    const { screenMode, tv } = setUp(async () => {
      throw new JellyfinError("not-found");
    });
    tv.choose("words");
    for (let i = 0; i < 6; i++) await tv.playing("film");
    expect(screenMode).toHaveBeenCalledTimes(3);
    await tv.playing("next film");
    expect(screenMode).toHaveBeenCalledTimes(4);
  });
});
