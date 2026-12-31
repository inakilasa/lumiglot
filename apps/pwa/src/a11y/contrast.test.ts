import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrast, over, parseHex, rootTokens } from "./contrast";

const read = (...path: string[]) => readFileSync(join(import.meta.dirname, "..", ...path), "utf8");
const tokens = rootTokens(read("styles", "tokens.css"));
const token = (name: string) => parseHex(tokens[name] ?? "");
const BLACK = parseHex("#000");

/** Text colours: at least 4.5:1 on every surface text sits on. */
const TEXT = ["--c-ink", "--c-ink-dim", "--c-cyan", "--c-yellow", "--c-ok", "--c-error"];
/** Surfaces: the app ground, raised panels, pressed controls, the black view, the subtitle box. */
const SURFACES = ["--c-ground", "--c-raised", "--c-raised-2"];

describe("colour tokens meet WCAG 2.2 AA", () => {
  it("reads every token it checks", () => {
    expect(Object.keys(tokens)).toEqual(
      expect.arrayContaining([...TEXT, ...SURFACES, "--c-edge", "--c-rec", "--c-rule"]),
    );
  });

  const backgrounds = {
    ...Object.fromEntries(SURFACES.map((s) => [s, token(s)])),
    "black view and subtitle box": BLACK,
  };

  for (const [name, bg] of Object.entries(backgrounds)) {
    it.each(TEXT)(`${name}: %s text is at least 4.5:1`, (t) => {
      expect(contrast(token(t), bg)).toBeGreaterThanOrEqual(4.5);
    });
    it(`${name}: control edges and the focus ring (non-text) are at least 3:1`, () => {
      expect(contrast(token("--c-edge"), bg)).toBeGreaterThanOrEqual(3);
      expect(contrast(token("--c-yellow"), bg)).toBeGreaterThanOrEqual(3);
      expect(contrast(token("--c-ink"), bg)).toBeGreaterThanOrEqual(3);
    });
  }

  it("the recording dot is at least 3:1 where it shows", () => {
    for (const s of SURFACES)
      expect(contrast(token("--c-rec"), token(s))).toBeGreaterThanOrEqual(3);
  });

  it("text on a selected word (black on yellow) is at least 4.5:1", () => {
    expect(contrast(BLACK, token("--c-yellow"))).toBeGreaterThanOrEqual(4.5);
  });

  it("disabled controls (50 % opacity) stay readable: at least 3:1", () => {
    for (const s of SURFACES) {
      const dim = over(token("--c-ink"), token(s), 0.5);
      expect(contrast(dim, token(s))).toBeGreaterThanOrEqual(3);
    }
  });

  it("no hard-coded colour in the feature stylesheets outside the tokens", () => {
    for (const path of [
      ["link", "link.css"],
      ["search", "search.css"],
      ["shadow", "shadow.css"],
      ["jellyfin", "jellyfin.css"],
      ["styles", "base.css"],
      ["styles", "player.css"],
      ["styles", "panels.css"],
      ["styles", "shell.css"],
      ["styles", "controls.css"],
      ["styles", "sheets.css"],
      ["styles", "screens.css"],
      ["styles", "lists.css"],
    ]) {
      expect(read(...path).match(/#[0-9a-f]{3,6}\b/gi) ?? [], path.join("/")).toEqual([]);
    }
  });

  it("documented exception: the blind-listening placeholder in the black view is deliberately dim", () => {
    // A design exception (docs/ACCESSIBILITY.md). Pinned so a change is a conscious one.
    const dim = over(parseHex("#fff"), BLACK, 0.14);
    expect(contrast(dim, BLACK)).toBeLessThan(3);
  });
});
