import { afterEach, describe, expect, it, vi } from "vitest";
import { createPlacementSaver } from "./placement-saver";

// The unit tests run without a DOM: the saver only needs the two timer functions.
const fakeWindow = {
  setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms) as unknown as number,
  clearTimeout: (id: number | undefined) => clearTimeout(id),
} as unknown as Window;
const place = { left: 0.1, bottom: 0.1, width: 0.5 };
afterEach(() => vi.useRealTimers());

describe("placement saver", () => {
  it("writes once after the user pauses", () => {
    vi.useFakeTimers();
    const save = vi.fn();
    const saver = createPlacementSaver(fakeWindow, save);
    saver.remember(place);
    saver.remember({ ...place, left: 0.2 });
    vi.advanceTimersByTime(400);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith({ ...place, left: 0.2 });
  });

  it("cancel drops what is waiting (the site was turned off)", () => {
    vi.useFakeTimers();
    const save = vi.fn();
    const saver = createPlacementSaver(fakeWindow, save);
    saver.remember(place);
    saver.cancel();
    saver.flush();
    vi.advanceTimersByTime(1000);
    expect(save).not.toHaveBeenCalled();
    expect(saver.waiting()).toBe(false);
  });
});
