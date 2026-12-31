import { describe, expect, it } from "vitest";
import { DESTINATIONS, destinationOf, linkBack } from "./routes";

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

  it("leaves the linked devices towards where they were opened", () => {
    expect(linkBack("settings").to).toBe("settings");
    expect(linkBack("devices").to).toBe("settings"); // the app was opened with a link
    expect(linkBack("watch").to).toBe("watch");
    expect(linkBack("words").to).toBe("watch");
    expect(linkBack("quiz").to).toBe("player");
  });
});
