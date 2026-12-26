import { describe, expect, it } from "vitest";
import { DESTINATIONS, destinationOf } from "./routes";

describe("navigation", () => {
  it("has exactly three destinations", () => {
    expect(DESTINATIONS).toEqual(["watch", "words", "settings"]);
  });

  it("puts the player, the search and the file under Ver", () => {
    for (const screen of ["watch", "find", "file", "player", "screen"] as const)
      expect(destinationOf(screen)).toBe("watch");
  });

  it("puts the level test and linked devices under Ajustes", () => {
    expect(destinationOf("placement")).toBe("settings");
    expect(destinationOf("devices")).toBe("settings");
  });
});
