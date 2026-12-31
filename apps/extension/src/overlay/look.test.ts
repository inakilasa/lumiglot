import { FILM_COLOURS } from "@lumiglot/ui";
import { describe, expect, it } from "vitest";
import { BOX_CSS, PANEL_CSS } from "./box-styles";
import { colourTokens, LOOK_CSS } from "./look";

describe("the app's look inside the box", () => {
  it("takes the colours from the shared tokens, for our host only", () => {
    const css = colourTokens(
      ":root {\n  color-scheme: dark;\n  --c-ink: #fff;\n  --s-1: 1rem;\n  --focus: 3px solid red;\n}",
    );
    expect(css).toBe(":host {\n--c-ink: #fff;\n--focus: 3px solid red;\n}");
  });

  it("knows every film's palette", () => {
    for (const name of FILM_COLOURS) expect(LOOK_CSS).toContain(`[data-film="${name}"]`);
  });

  it("defines every colour the box and the word card use", () => {
    const used = `${BOX_CSS}${PANEL_CSS}`.match(/var\(--(c-[\w-]+|focus)/g) ?? [];
    expect(used.length).toBeGreaterThan(0);
    for (const use of used) expect(LOOK_CSS).toContain(`${use.slice(4)}:`);
  });

  it("does not depend on the page's text size (rem) nor loads anything", () => {
    expect(`${BOX_CSS}${PANEL_CSS}`).not.toMatch(/\drem\b|url\(|@import/);
  });
});
