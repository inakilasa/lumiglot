import { describe, expect, it } from "vitest";
import {
  boxRect,
  movedBox,
  type Placement,
  placementFromRect,
  type Rect,
  resizedBox,
  usualPlacement,
  visibleBounds,
} from "./placement";

const viewport = { width: 1280, height: 720 };
const video: Rect = { left: 100, top: 50, width: 800, height: 450 };
const bounds = visibleBounds(video, viewport) as Rect;

describe("usual place", () => {
  it("is bottom centre and clear of the controls", () => {
    const box = boxRect(usualPlacement(video), video, 60, bounds);
    expect(box.left + box.width / 2).toBeCloseTo(video.left + video.width / 2);
    const clearance = video.top + video.height - (box.top + box.height);
    expect(clearance).toBeGreaterThanOrEqual(72);
  });

  it("keeps the same fractions when the video gets bigger", () => {
    const big: Rect = { left: 0, top: 0, width: 1920, height: 1080 };
    const box = boxRect(
      usualPlacement(big),
      big,
      80,
      visibleBounds(big, { width: 1920, height: 1080 }) as Rect,
    );
    expect(box.width).toBeCloseTo(1920 * 0.7);
  });
});

describe("visibleBounds", () => {
  it("cuts the video by the window", () => {
    const partly: Rect = { left: -100, top: 600, width: 800, height: 450 };
    expect(visibleBounds(partly, viewport)).toEqual({ left: 0, top: 600, width: 700, height: 120 });
  });

  it("is null when the video is out of the window", () => {
    expect(visibleBounds({ left: 0, top: 800, width: 100, height: 100 }, viewport)).toBeNull();
  });
});

describe("a stored place never leaves the screen", () => {
  it("clamps a place that points outside", () => {
    const lost: Placement = { left: 5, bottom: -3, width: 0.5 };
    const box = boxRect(lost, video, 60, bounds);
    expect(box.left + box.width).toBeLessThanOrEqual(bounds.left + bounds.width);
    expect(box.top + box.height).toBeLessThanOrEqual(bounds.top + bounds.height);
    expect(box.left).toBeGreaterThanOrEqual(bounds.left);
  });

  it("stays inside what is visible when the video is half scrolled out", () => {
    const partly: Rect = { left: 100, top: 400, width: 800, height: 450 };
    const visible = visibleBounds(partly, viewport) as Rect;
    const box = boxRect(usualPlacement(partly), partly, 60, visible);
    expect(box.top + box.height).toBeLessThanOrEqual(viewport.height);
  });
});

describe("moving and resizing", () => {
  const start = boxRect(usualPlacement(video), video, 60, bounds);

  it("moves and stops at the edges", () => {
    expect(movedBox(start, 10, -10, bounds)).toMatchObject({
      left: start.left + 10,
      top: start.top - 10,
    });
    expect(movedBox(start, 9999, 9999, bounds).left + start.width).toBe(bounds.left + bounds.width);
    expect(movedBox(start, -9999, -9999, bounds).top).toBe(bounds.top);
  });

  it("resizes from the right keeping the left edge", () => {
    const next = resizedBox(start, "right", -100, bounds);
    expect(next.left).toBe(start.left);
    expect(next.width).toBe(start.width - 100);
  });

  it("resizes from the left keeping the right edge", () => {
    const next = resizedBox(start, "left", 100, bounds);
    expect(next.left + next.width).toBeCloseTo(start.left + start.width);
  });

  it("never gets thinner than a readable minimum", () => {
    expect(resizedBox(start, "right", -9999, bounds).width).toBe(160);
  });

  it("round-trips through a placement", () => {
    const moved = movedBox(start, 40, -30, bounds);
    const back = boxRect(placementFromRect(moved, video), video, moved.height, bounds);
    expect(back.left).toBeCloseTo(moved.left);
    expect(back.top).toBeCloseTo(moved.top);
    expect(back.width).toBeCloseTo(moved.width);
  });
});
