import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrast, over, parseHex, rootTokens } from "./contrast";

const css = readFileSync(join(import.meta.dirname, "..", "styles.css"), "utf8");
const link = readFileSync(join(import.meta.dirname, "..", "link", "link.css"), "utf8");
const tokens = rootTokens(css);
const token = (name: string) => parseHex(tokens[name] ?? "");
const BLACK = parseHex("#000");

/** Every literal status colour in the stylesheets, checked as text (4.5:1) on both backgrounds. */
const literal = (source: string, pattern: RegExp) => {
  const found = source.match(pattern)?.[0];
  if (!found) throw new Error(`colour not found: ${pattern}`);
  return parseHex(found);
};

describe("colour tokens meet WCAG 2.2 AA", () => {
  it("reads the tokens it checks", () => {
    expect(Object.keys(tokens)).toEqual(
      expect.arrayContaining(["--bg", "--fg", "--muted", "--accent"]),
    );
  });

  const backgrounds = { app: token("--bg"), "black view": BLACK };

  for (const [name, bg] of Object.entries(backgrounds)) {
    it.each(["--fg", "--muted", "--accent"])(`${name}: %s text is at least 4.5:1`, (t) => {
      expect(contrast(token(t), bg)).toBeGreaterThanOrEqual(4.5);
    });
    it(`${name}: status colours (ok, error, danger) are at least 4.5:1`, () => {
      expect(contrast(literal(css, /#7bd88f/), bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(literal(css, /#ff8a80/), bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(literal(link, /#7bd88f/), bg)).toBeGreaterThanOrEqual(4.5);
    });
  }

  it("the yellow primary button reads: --bg on --accent is at least 4.5:1", () => {
    expect(contrast(token("--bg"), token("--accent"))).toBeGreaterThanOrEqual(4.5);
  });

  it("controls and focus rings (non-text) are at least 3:1 on both backgrounds", () => {
    for (const bg of Object.values(backgrounds)) {
      expect(contrast(token("--muted"), bg)).toBeGreaterThanOrEqual(3);
      expect(contrast(token("--accent"), bg)).toBeGreaterThanOrEqual(3);
    }
  });

  it("the recording dot (#e5484d) is at least 3:1 on the app background", () => {
    expect(contrast(literal(css, /#e5484d/), token("--bg"))).toBeGreaterThanOrEqual(3);
  });

  it("dimmed text (0.85 and 0.6 opacity) stays at least 4.5:1", () => {
    for (const a of [0.85, 0.6]) {
      expect(contrast(over(token("--fg"), token("--bg"), a), token("--bg"))).toBeGreaterThanOrEqual(
        4.5,
      );
    }
  });

  it("documented exception: the blind-listening placeholder in the black view is deliberately dim", () => {
    // Agreed with the maintainer (docs/ACCESSIBILITY.md). Pinned so a change is a conscious one.
    const dim = over(parseHex("#fff"), BLACK, 0.14);
    expect(contrast(dim, BLACK)).toBeLessThan(3);
  });
});
