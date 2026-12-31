import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FILM_COLOURS } from "@lumiglot/ui";
import { describe, expect, it } from "vitest";
import { blockTokens, contrast, over, parseHex, rootTokens } from "./contrast";

const read = (...path: string[]) => readFileSync(join(import.meta.dirname, "..", ...path), "utf8");
/** The stylesheets shared with the browser extension. */
const shared = (name: string) =>
  readFileSync(join(import.meta.dirname, "../../../../packages/ui/styles", name), "utf8");
const tokens = rootTokens(shared("tokens.css"));
const filmCss = shared("film.css");
const token = (name: string) => parseHex(tokens[name] ?? "");
const BLACK = parseHex("#000");

/** Text colours: at least 4.5:1 on every surface text sits on. */
const TEXT = ["--c-ink", "--c-ink-dim", "--c-tint", "--c-yellow", "--c-ok", "--c-error"];
/** Surfaces: the app ground, raised panels, pressed controls, the black view. */
const SURFACES = ["--c-ground", "--c-raised", "--c-raised-2"];

describe("colour tokens meet WCAG 2.2 AA", () => {
  it("reads every token it checks", () => {
    expect(Object.keys(tokens)).toEqual(
      expect.arrayContaining([...TEXT, ...SURFACES, "--c-edge", "--c-rec", "--c-rule"]),
    );
  });

  const backgrounds = {
    ...Object.fromEntries(SURFACES.map((s) => [s, token(s)])),
    "black view": BLACK,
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

  describe.each(FILM_COLOURS)("the %s film", (name) => {
    const film = {
      ...tokens,
      ...blockTokens(filmCss, `[data-film="${name}"]`),
      ...blockTokens(filmCss, `:root[data-film="${name}"]`),
    };
    const colour = (key: string) => parseHex(film[key] ?? "");

    it("has its own surfaces, not the ones of the app", () => {
      for (const s of SURFACES) expect(film[s]).not.toBe(tokens[s]);
    });

    it("text on its colour (covers, word card, film bar) is at least 4.5:1", () => {
      for (const s of ["--c-field", "--c-field-2"])
        expect(contrast(colour("--c-on"), colour(s))).toBeGreaterThanOrEqual(4.5);
    });

    it("text, edges and the focus ring hold on its surfaces and on black", () => {
      for (const bg of [...SURFACES.map(colour), BLACK]) {
        for (const text of TEXT) expect(contrast(colour(text), bg)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(colour("--c-edge"), bg)).toBeGreaterThanOrEqual(3);
      }
    });

    it("its light colour reads on the app's own ground (saved words)", () => {
      for (const s of SURFACES)
        expect(contrast(colour("--c-tint"), token(s))).toBeGreaterThanOrEqual(4.5);
    });

    it("disabled controls and the recording dot are at least 3:1", () => {
      for (const s of [...SURFACES, "--c-field"]) {
        const ink = colour(s === "--c-field" ? "--c-on" : "--c-ink");
        const dim = over(ink, colour(s), s === "--c-field" ? 0.75 : 0.5);
        expect.soft(contrast(dim, colour(s)), `disabled on ${s}`).toBeGreaterThanOrEqual(3);
      }
      for (const s of SURFACES)
        expect
          .soft(contrast(colour("--c-rec"), colour(s)), `dot on ${s}`)
          .toBeGreaterThanOrEqual(3);
    });
  });

  it("no hard-coded colour in the feature stylesheets outside the tokens", () => {
    for (const path of [
      ["link", "link.css"],
      ["search", "search.css"],
      ["shadow", "shadow.css"],
      ["jellyfin", "jellyfin.css"],
      ["styles", "player.css"],
      ["styles", "panels.css"],
      ["styles", "shell.css"],
      ["styles", "controls.css"],
      ["styles", "sheets.css"],
      ["styles", "screens.css"],
      ["styles", "lists.css"],
      ["styles", "cover.css"],
      ["styles", "study.css"],
      ["styles", "text.css"],
    ]) {
      expect(read(...path).match(/#[0-9a-f]{3,6}\b/gi) ?? [], path.join("/")).toEqual([]);
    }
    for (const name of ["base.css", "segments.css"])
      expect(shared(name).match(/#[0-9a-f]{3,6}\b/gi) ?? [], name).toEqual([]);
  });

  it("documented exception: the blind-listening placeholder in the black view is deliberately dim", () => {
    // A design exception (docs/ACCESSIBILITY.md). Pinned so a change is a conscious one.
    const dim = over(parseHex("#fff"), BLACK, 0.14);
    expect(contrast(dim, BLACK)).toBeLessThan(3);
  });
});
