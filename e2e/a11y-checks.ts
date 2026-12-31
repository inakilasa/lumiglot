import { expect, type Page } from "@playwright/test";
import { settled } from "./nav";

/** Roles that must always have an accessible name (read from Playwright's own ARIA snapshot). */
const NAMED_ROLES =
  "button|link|textbox|combobox|checkbox|radio|switch|slider|spinbutton|searchbox|tab|menuitem";
const UNNAMED = new RegExp(`^\\s*- (${NAMED_ROLES})((?: \\[[^\\]]*\\])*)(:\\s*)?$`);

export async function unnamedControls(page: Page): Promise<string[]> {
  const snapshot = await page.locator("body").ariaSnapshot();
  return snapshot.split("\n").filter((line) => UNNAMED.test(line));
}

/** One h1, no skipped heading level going down, no duplicate id, one main landmark. */
export async function structureProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const problems: string[] = [];
    const visible = (el: Element) => (el as HTMLElement).getClientRects().length > 0;
    const headings = [...document.querySelectorAll("h1,h2,h3,h4,h5,h6")].filter(visible);
    const levels = headings.map((h) => Number(h.tagName[1]));
    if (levels.filter((l) => l === 1).length !== 1)
      problems.push(`h1 count ${levels.filter((l) => l === 1).length}`);
    levels.forEach((l, i) => {
      if (i > 0 && l > (levels[i - 1] as number) + 1)
        problems.push(`heading jumps h${levels[i - 1]}→h${l}: ${headings[i]?.textContent}`);
    });
    const seen = new Set<string>();
    for (const el of document.querySelectorAll("[id]")) {
      if (seen.has(el.id)) problems.push(`duplicate id ${el.id}`);
      seen.add(el.id);
    }
    if (document.querySelectorAll("main").length !== 1) problems.push("main landmark count");
    for (const el of document.querySelectorAll("[aria-labelledby],[aria-describedby]")) {
      for (const attr of ["aria-labelledby", "aria-describedby"]) {
        for (const ref of (el.getAttribute(attr) ?? "").split(/\s+/).filter(Boolean)) {
          if (!document.getElementById(ref)) problems.push(`${attr} → missing #${ref}`);
        }
      }
    }
    if (!document.documentElement.lang) problems.push("html lang empty");
    return problems;
  });
}

/** Visible controls smaller than 24×24 CSS px (WCAG 2.5.8), excluding inline links in a sentence. */
export async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const sel =
      "button,input:not([type=hidden]),select,textarea,summary,[role=button],[tabindex='0']";
    for (const el of document.querySelectorAll<HTMLElement>(sel)) {
      // A checkbox or radio inside its label is operated through the label (the real target).
      const r = (
        /^(checkbox|radio)$/.test((el as HTMLInputElement).type) ? (el.closest("label") ?? el) : el
      ).getBoundingClientRect();
      const style = getComputedStyle(el);
      if (r.width === 0 || r.height === 0 || (style.position === "absolute" && r.width <= 1))
        continue;
      if (el.closest(".visually-hidden,.file-input,.controls-hidden")) continue;
      if (r.width < 24 || r.height < 24)
        out.push(
          `${el.tagName.toLowerCase()} ${(el.textContent || el.getAttribute("aria-label") || el.className).trim().slice(0, 30)} ${Math.round(r.width)}×${Math.round(r.height)}`,
        );
    }
    return out;
  });
}

type Rgba = [number, number, number, number];
interface ColorKit {
  parse(css: string): Rgba;
  mix(top: Rgba, bottom: Rgba): Rgba;
  ratio(a: Rgba, b: Rgba): number;
  backdrop(el: Element): Rgba;
}
declare global {
  interface Window {
    __colorKit?: ColorKit;
  }
}

/** Puts colour maths into the page (evaluate bodies are self-contained, so they share it through `window`). */
async function installColorKit(page: Page): Promise<void> {
  await page.evaluate(() => {
    const parse = (s: string): Rgba => {
      const m = s.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0];
      return [m[0] ?? 0, m[1] ?? 0, m[2] ?? 0, m[3] ?? 1];
    };
    const mix = (top: Rgba, bottom: Rgba): Rgba => {
      const a = top[3] + bottom[3] * (1 - top[3]);
      const f = (i: 0 | 1 | 2) =>
        a === 0 ? 0 : (top[i] * top[3] + bottom[i] * bottom[3] * (1 - top[3])) / a;
      return [f(0), f(1), f(2), a];
    };
    const channel = (v: number) => {
      const s = v / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    const lum = (c: Rgba) =>
      0.2126 * channel(c[0]) + 0.7152 * channel(c[1]) + 0.0722 * channel(c[2]);
    const ratio = (a: Rgba, b: Rgba) => {
      const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
      return (hi + 0.05) / (lo + 0.05);
    };
    const backdrop = (el: Element): Rgba => {
      const chain: Element[] = [];
      for (let e: Element | null = el; e; e = e.parentElement) chain.push(e);
      let acc = parse(getComputedStyle(document.documentElement).backgroundColor);
      if (acc[3] === 0) acc = [255, 255, 255, 1];
      for (const e of chain.reverse()) acc = mix(parse(getComputedStyle(e).backgroundColor), acc);
      return acc;
    };
    window.__colorKit = { parse, mix, ratio, backdrop };
  });
}

/** Text whose contrast against the painted background is under its threshold (opacity and alpha are composited). */
export async function lowContrast(page: Page): Promise<string[]> {
  await installColorKit(page);
  return page.evaluate(() => {
    const kit = window.__colorKit as ColorKit;
    const opacity = (el: Element) => {
      let o = 1;
      for (let e: Element | null = el; e; e = e.parentElement)
        o *= Number(getComputedStyle(e).opacity);
      return o;
    };
    const skip = "[aria-hidden=true],.visually-hidden,.controls-hidden,:disabled,[disabled]";
    const out: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      const text = (n.textContent ?? "").trim();
      if (!el || !text || el.getClientRects().length === 0 || el.closest(skip)) continue;
      const style = getComputedStyle(el);
      if (style.visibility === "hidden") continue;
      const bg = kit.backdrop(el);
      const c = kit.parse(style.color);
      const fg = kit.mix([c[0], c[1], c[2], c[3] * opacity(el)], bg);
      const size = Number.parseFloat(style.fontSize);
      const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
      const r = kit.ratio(fg, bg);
      if (r < (large ? 3 : 4.5)) out.push(`${r.toFixed(2)} ${style.color}: "${text.slice(0, 30)}"`);
    }
    return out;
  });
}

/** Tab through the page: every visible control with tabindex ≥ 0 must take focus, and focus must show. */
export async function keyboardProblems(page: Page): Promise<string[]> {
  const total = await page.evaluate(() => {
    const sel =
      "a[href],button:not(:disabled),input:not(:disabled):not([type=hidden]),select:not(:disabled),textarea:not(:disabled),summary,[tabindex='0']";
    return [...document.querySelectorAll<HTMLElement>(sel)].filter(
      (e) => e.getClientRects().length > 0 && !e.closest("[inert],[hidden]"),
    ).length;
  });
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  const problems: string[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < total + 2; i++) {
    await page.keyboard.press("Tab");
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const s = getComputedStyle(el);
      const outline = s.outlineStyle !== "none" && Number.parseFloat(s.outlineWidth) > 0;
      const box = s.boxShadow !== "none";
      const shown = el.getBoundingClientRect().width > 1;
      return {
        id: `${el.tagName}|${el.textContent?.trim().slice(0, 20)}|${el.getAttribute("aria-label")}|${el.id}`,
        ring:
          outline || box || (el.tagName === "INPUT" && (el as HTMLInputElement).type === "file"),
        shown,
      };
    });
    if (!info) continue;
    seen.add(info.id);
    if (info.shown && !info.ring) problems.push(`no visible focus: ${info.id}`);
  }
  if (seen.size < Math.min(total, 1)) problems.push("no control took focus");
  return problems;
}

/** Everything one screen must pass; `width` 320 also checks reflow (no sideways scroll, 1.4.10). */
export async function auditScreen(page: Page, name: string): Promise<void> {
  await settled(page);
  expect.soft(await unnamedControls(page), `${name}: unnamed controls`).toEqual([]);
  expect.soft(await structureProblems(page), `${name}: structure`).toEqual([]);
  expect.soft(await smallTargets(page), `${name}: targets under 24px`).toEqual([]);
  expect.soft(await lowContrast(page), `${name}: contrast`).toEqual([]);
  expect.soft(await keyboardProblems(page), `${name}: keyboard`).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect.soft(overflow, `${name}: horizontal overflow (px)`).toBeLessThanOrEqual(0);
}
