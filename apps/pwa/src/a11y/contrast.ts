/** WCAG 2.2 contrast maths (1.4.3, 1.4.11), shared by the token test. Colours are `#rgb`/`#rrggbb`. */
export type Rgb = readonly [number, number, number];

export function parseHex(hex: string): Rgb {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h;
  if (!/^[0-9a-f]{6}$/i.test(full)) throw new Error(`not a hex colour: ${hex}`);
  return [0, 2, 4].map((i) => Number.parseInt(full.slice(i, i + 2), 16)) as unknown as Rgb;
}

const channel = (v: number): number => {
  const s = v / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

export function luminance([r, g, b]: Rgb): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** `top` drawn over `bottom` with the given opacity. */
export function over(top: Rgb, bottom: Rgb, alpha: number): Rgb {
  return top.map((v, i) =>
    Math.round(v * alpha + (bottom[i] as number) * (1 - alpha)),
  ) as unknown as Rgb;
}

/** Custom properties declared in the first block with exactly this selector. */
export function blockTokens(css: string, selector: string): Record<string, string> {
  const start = `\n${css}`.indexOf(`\n${selector} {`);
  if (start < 0) return {};
  const block = css.slice(css.indexOf("{", start) + 1, css.indexOf("}", start));
  return Object.fromEntries(
    [...block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], (m[2] as string).trim()]),
  );
}

/** Custom properties declared in the first `:root { … }` block of a stylesheet. */
export const rootTokens = (css: string): Record<string, string> => blockTokens(css, ":root");
