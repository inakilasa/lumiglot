import { describe, expect, it } from "vitest";
import { TrackModes } from "./track-modes";

describe("TrackModes", () => {
  it("only turns disabled tracks to hidden and gives back exactly what it changed", () => {
    const modes = new TrackModes<{ mode: string }>();
    const off = { mode: "disabled" };
    const shown = { mode: "showing" };
    modes.load(off);
    modes.load(shown);
    expect(off.mode).toBe("hidden");
    expect(shown.mode).toBe("showing");
    modes.restoreExcept();
    expect(off.mode).toBe("disabled");
    expect(shown.mode).toBe("showing");
  });

  it("keeps the tracks still in use and leaves a mode the page changed since", () => {
    const modes = new TrackModes<{ mode: string }>();
    const keep = { mode: "disabled" };
    const drop = { mode: "disabled" };
    const pageChanged = { mode: "disabled" };
    for (const t of [keep, drop, pageChanged]) modes.load(t);
    pageChanged.mode = "showing";
    modes.restoreExcept(new Set([keep]));
    expect(keep.mode).toBe("hidden");
    expect(drop.mode).toBe("disabled");
    expect(pageChanged.mode).toBe("showing");
    modes.restoreExcept();
    expect(keep.mode).toBe("disabled");
  });
});
