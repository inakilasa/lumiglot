import { mkdirSync } from "node:fs";
import { type Browser, expect, type Page } from "@playwright/test";
import { prepare } from "./fixtures";
import { openPlayer } from "./helpers";
import { openSheet, toFilm } from "./nav";

// Two browser contexts through the relay Worker on local workerd (playwright.config.ts): the
// phone has a film open and the tablet becomes its subtitle screen. Never the production relay.

export const FR = [
  "1\n00:00:10,000 --> 00:10:00,000\nIl faut se réveiller, Neo.",
  "2\n00:10:00,000 --> 00:20:00,000\nSuivez le lapin blanc.",
  "3\n00:20:00,000 --> 00:30:00,000\nLa pilule rouge ou bleue.",
].join("\n\n");
export const FR_NATIVE = [
  "1\n00:00:10,000 --> 00:10:00,000\nYou must wake up, Neo.",
  "2\n00:10:00,000 --> 00:20:00,000\nFollow the white rabbit.",
  "3\n00:20:00,000 --> 00:30:00,000\nThe red pill or the blue.",
].join("\n\n");

export interface Devices {
  phone: Page;
  tablet: Page;
}

const linked = (page: Page) =>
  expect(page.getByText("Linked and working.")).toBeVisible({ timeout: 20_000 });

/** The phone opens the film and syncs by hand; both link; the tablet becomes the screen. */
export async function phoneAndScreen(
  browser: Browser,
  sizes: { phone: { width: number; height: number }; tablet: { width: number; height: number } },
  options: {
    /** The tablet's language (screenshots in Spanish); the phone is set up in English. */
    tabletLocale?: string;
    srt?: string;
    nativeSrt?: string;
    lang?: string;
    /** Sync by hand on the phone (default); false = it will listen instead. */
    sync?: boolean;
    microphone?: boolean;
    /** Runs on the tablet before it opens anything (e.g. to be able to cut its socket). */
    prepareTablet?: (page: Page) => Promise<void>;
  } = {},
): Promise<Devices> {
  const make = async (viewport: { width: number; height: number }, locale?: string) => {
    const context = await browser.newContext({
      viewport,
      ...(locale ? { locale } : {}),
      ...(options.microphone ? { permissions: ["microphone" as const] } : {}),
    });
    return context.newPage();
  };
  const phone = await make(sizes.phone);
  const tablet = await make(sizes.tablet, options.tabletLocale);
  await options.prepareTablet?.(tablet);
  await prepare(phone);
  await prepare(tablet);
  const en = options.tabletLocale === undefined;
  await openPlayer(phone, {
    lang: options.lang ?? "fr",
    srt: options.srt ?? FR,
    nativeSrt: options.nativeSrt ?? (options.srt ? "" : FR_NATIVE),
  });
  if (options.sync !== false) {
    await openSheet(phone, "Sync");
    await phone.getByRole("button", { name: "I hear this line now" }).click();
  }
  await phone.getByRole("button", { name: "Settings" }).click();
  await phone.getByRole("button", { name: /^Linked devices/ }).click();
  await phone.getByRole("button", { name: "Show QR" }).click();
  await phone.getByText("Show the link as text").click();
  const link = await phone.getByRole("textbox").inputValue();
  await tablet.goto(link);
  await tablet.getByRole("button", { name: en ? "Link" : "Vincular", exact: true }).click();
  await phone.getByRole("button", { name: "Done" }).click();
  await expect(
    tablet.getByText(en ? "Linked and working." : "Vinculado y funcionando."),
  ).toBeVisible({
    timeout: 20_000,
  });
  await linked(phone);
  await toFilm(phone);
  return { phone, tablet };
}

export async function becomeScreen(tablet: Page, en = true) {
  await tablet
    .getByRole("button", {
      name: en ? "Use this device as subtitle screen" : /Usar este dispositivo como pantalla/,
    })
    .click();
}

/** What a person sees: on screen, not blurred, not hidden, not outside the page. */
export async function expectReadable(page: Page, selector: string) {
  const box = await page.locator(selector).first().boundingBox();
  expect(box).not.toBeNull();
  const view = page.viewportSize();
  if (!box || !view) return;
  expect(box.width).toBeGreaterThan(20);
  expect(box.x).toBeGreaterThanOrEqual(-1);
  expect(box.x + box.width).toBeLessThanOrEqual(view.width + 1);
  const style = await page
    .locator(selector)
    .first()
    .evaluate((el) => {
      const s = getComputedStyle(el);
      return { filter: s.filter, opacity: s.opacity, visibility: s.visibility };
    });
  expect(style.filter).not.toContain("blur");
  expect(style.visibility).toBe("visible");
  expect(Number(style.opacity)).toBeGreaterThan(0.5);
}

/** Two visible blocks must not sit on top of each other. */
export async function expectNoOverlap(page: Page, a: string, b: string) {
  const [x, y] = await Promise.all([
    page.locator(a).first().boundingBox(),
    page.locator(b).first().boundingBox(),
  ]);
  expect(x && y).toBeTruthy();
  if (!x || !y) return;
  const apart = x.y + x.height <= y.y + 1 || y.y + y.height <= x.y + 1;
  expect(apart).toBe(true);
}

/** Both devices side by side in one picture for a human look (only when `dir` is set). */
export async function sideBySide(
  browser: Browser,
  dir: string | undefined,
  phone: Page,
  tablet: Page,
  name: string,
) {
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  const [a, b] = await Promise.all([phone.screenshot(), tablet.screenshot()]);
  const pv = phone.viewportSize();
  const tv = tablet.viewportSize();
  const page = await browser.newPage({
    viewport: {
      width: (pv?.width ?? 400) + (tv?.width ?? 800) + 72,
      height: Math.max(pv?.height ?? 0, tv?.height ?? 0) + 48,
    },
  });
  const img = (png: Buffer) =>
    `<img src="data:image/png;base64,${png.toString("base64")}" style="border:1px solid #666">`;
  await page.setContent(
    `<body style="margin:0;background:#333;display:flex;gap:24px;padding:24px;align-items:flex-start">${img(a)}${img(b)}</body>`,
  );
  await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
  await page.close();
}
