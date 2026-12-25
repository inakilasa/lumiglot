import { describe, expect, it } from "vitest";
import type { SeenFrame } from "./frame-census";
import { frameSites, framesForListening } from "./frame-verdict";

const PAGE = "http://127.0.0.1:4180";
const PLAYER = "http://localhost:4180";
const BIG = 800 * 450;

function frame(frameId: number, origin: string, extra: Partial<SeenFrame> = {}): SeenFrame {
  return {
    frameId,
    origin,
    ancestors: frameId === 0 ? [] : [PAGE],
    protectedMedia: false,
    children: [],
    inline: 0,
    incomplete: false,
    ...extra,
  };
}

describe("framesForListening", () => {
  it("allows a page without frames, and a frame the census reached", () => {
    expect(framesForListening([frame(0, PAGE)])).toBe("ok");
    const top = frame(0, PAGE, { children: [{ origin: PLAYER, area: BIG }] });
    expect(framesForListening([top, frame(3, PLAYER)])).toBe("ok");
  });

  it("refuses when a frame could not be looked at (no permission, sandboxed, extension frame)", () => {
    const top = frame(0, PAGE, { children: [{ origin: PLAYER, area: 1 }] });
    expect(framesForListening([top])).toBe("unseen");
    const sandboxed = frame(0, PAGE, { children: [{ origin: "null", area: BIG }] });
    expect(framesForListening([sandboxed])).toBe("unseen");
    const two = frame(0, PAGE, {
      children: [
        { origin: PLAYER, area: BIG },
        { origin: PLAYER, area: BIG },
      ],
    });
    expect(framesForListening([two, frame(3, PLAYER)])).toBe("unseen");
  });

  it("refuses when an unseen frame sits between the page and a seen one", () => {
    const top = frame(0, PAGE, { children: [{ origin: PLAYER, area: BIG }] });
    // The player frame navigated to an unseen site that embeds the player's origin again.
    const nested = frame(4, PLAYER, { ancestors: ["https://middle.example", PAGE] });
    expect(framesForListening([top, nested])).toBe("unseen");
    expect(framesForListening([top, frame(4, PLAYER, { ancestors: null })])).toBe("unseen");
  });

  it("fails closed: frames it could not count, and a same-origin frame that hides an unseen one", () => {
    expect(framesForListening([frame(0, PAGE, { incomplete: true })])).toBe("unseen");
    // The player frame walked its own same-origin child inline, which ALSO reported itself; the
    // second frame the page lists (a blob: frame of the player's origin) was never seen.
    const top = frame(0, PAGE, {
      children: [
        { origin: PLAYER, area: BIG },
        { origin: PLAYER, area: BIG },
      ],
    });
    const player = frame(3, PLAYER, { inline: 1 });
    const walkedChild = frame(5, PLAYER, { ancestors: [PLAYER, PAGE] });
    expect(framesForListening([top, player, walkedChild])).toBe("unseen");
    const oneFrame = frame(0, PAGE, { children: [{ origin: PLAYER, area: BIG }] });
    expect(framesForListening([oneFrame, player, walkedChild])).toBe("ok");
  });

  it("refuses protected media anywhere it can see, and without the top page", () => {
    const top = frame(0, PAGE, { children: [{ origin: PLAYER, area: BIG }] });
    expect(framesForListening([top, frame(3, PLAYER, { protectedMedia: true })])).toBe("protected");
    expect(framesForListening([frame(3, PLAYER)])).toBe("unseen");
  });
});

describe("frameSites", () => {
  it("lists big frames of other sites, marks allowed ones and refused ones, skips small ones", () => {
    const top = frame(0, PAGE, {
      children: [
        { origin: PLAYER, area: BIG },
        { origin: "https://ads.example", area: 300 * 50 },
        { origin: "https://www.netflix.com", area: BIG },
        { origin: PAGE, area: BIG },
        { origin: "null", area: BIG },
      ],
    });
    expect(frameSites([top], PAGE, ["https://old.example"])).toEqual([
      { origin: PLAYER, refused: false, allowed: false },
      { origin: "https://old.example", refused: false, allowed: true },
      { origin: "https://www.netflix.com", refused: true, allowed: false },
    ]);
  });
});
