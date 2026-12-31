import { describe, expect, it } from "vitest";
import { ADVANCED_FEATURES, FEATURE_MODES, type Feature, placementOf, shows } from "./features";

describe("which feature belongs to which mode", () => {
  it("puts in the advanced mode exactly what the brief lists, plus the code behind an error", () => {
    expect([...ADVANCED_FEATURES].sort()).toEqual(
      [
        "speechModels",
        "syncDiagnostics",
        "errorDetail", // the plain message itself is always shown
        "batterySaver",
        "nativeLineOptions",
        "previousLine",
        "blindListening",
        "shadowing",
        "tvExport",
        "ankiExport",
        "jellyfin",
        "linkedDevices",
      ].sort(),
    );
  });

  it("keeps the simple mode's essentials in it", () => {
    const essentials: Feature[] = [
      "subtitle",
      "wordMeaning",
      "saveWord",
      "subtitleMode",
      "syncListen",
      "syncHearNow",
      "pause",
      "fineTiming",
      "blackView",
      "fontSize",
    ];
    for (const feature of essentials) expect(placementOf(feature)).toBe("simple");
  });

  it("never hides microphone errors, privacy notes or pairing links", () => {
    for (const feature of ["micErrors", "micPrivacy", "pairingLinks"] as const) {
      expect(shows(feature, "simple")).toBe(true);
      expect(shows(feature, "advanced")).toBe(true);
    }
  });

  it("shows an advanced feature in simple mode only while it is switched on", () => {
    expect(shows("blindListening", "simple")).toBe(false);
    expect(shows("blindListening", "simple", true)).toBe(true);
    expect(shows("blindListening", "advanced")).toBe(true);
  });

  it("shows everything in the advanced mode", () => {
    for (const feature of Object.keys(FEATURE_MODES) as Feature[]) {
      expect(shows(feature, "advanced")).toBe(true);
    }
  });
});
