// The generic <video> adapter on OUR local fixtures (apps/extension/test-page): a plain page with two
// <track>s, a page that swaps its video, a Jellyfin-shaped page. Our clip, invented lines, no third party.
import type { BrowserContext, Page, Worker } from "@playwright/test";
import { box, expect, overlayBox, test, turnOn } from "./fixture";

const BASE = "http://127.0.0.1:4180";
const notice = (page: Page) => page.locator("lumiglot-overlay .notice");

async function open(context: BrowserContext, worker: Worker, id: string, path: string, at = 2) {
  const page = await context.newPage();
  await page.goto(`${BASE}${path}`);
  await page.waitForFunction(() => document.querySelector("video") !== null);
  await seek(page, at);
  const popup = await turnOn(context, worker, id, page);
  await page.bringToFront();
  return { page, popup };
}

const seek = (page: Page, seconds: number, selector = "video") =>
  page.evaluate(
    ([at, css]) => {
      for (const v of document.querySelectorAll<HTMLVideoElement>(css as string)) {
        v.pause();
        v.currentTime = at as number;
      }
    },
    [seconds, selector] as const,
  );

const modes = (page: Page) =>
  page.evaluate(() => [...(document.querySelector("video")?.textTracks ?? [])].map((t) => t.mode));

const rectOf = async (page: Page, selector: string) => {
  const found = await page.locator(selector).first().boundingBox();
  if (!found) throw new Error(`no ${selector}`);
  return found;
};

test("plain page: reads the English track, adds the Spanish one, restores the page's modes", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page, popup } = await open(context, worker, extensionId, "/generic.html");
  expect(await modes(page)).toEqual(["hidden", "hidden"]);
  await expect(overlayBox(page)).toContainText("I think we should talk about it tomorrow.");
  await expect(overlayBox(page)).not.toContainText("Ana"); // the <v Ana> tag is markup, not text
  const [b, v, bar] = [
    await box(page),
    await rectOf(page, "video"),
    await rectOf(page, ".controls"),
  ];
  expect(b.x).toBeGreaterThanOrEqual(v.x);
  expect(b.x + b.width).toBeLessThanOrEqual(v.x + v.width + 1);
  expect(b.y + b.height).toBeLessThanOrEqual(bar.y - 4);

  await popup.locator("#mode").selectOption("native");
  await expect(page.locator("lumiglot-overlay .line.native")).toHaveText(
    "Creo que deberíamos hablarlo mañana.",
  );
  await seek(page, 25);
  await expect(page.locator("lumiglot-overlay .line.native").last()).toHaveText(
    "pero nunca es puntual.",
  );

  await popup.locator("#toggle").uncheck();
  await expect(page.locator("lumiglot-overlay")).toHaveCount(0);
  expect(await modes(page)).toEqual(["disabled", "disabled"]);
});

test("a track the page shows stays shown, but its text is hidden only while the box is on", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page, popup } = await open(context, worker, extensionId, "/generic.html?showing");
  await expect(overlayBox(page)).toContainText("I think we should talk");
  const cueRules = () =>
    page.evaluate(() =>
      document.adoptedStyleSheets.some((s) =>
        [...s.cssRules].some((r) => r.cssText.includes("::cue")),
      ),
    );
  expect(await cueRules()).toBe(true);
  expect(await modes(page)).toEqual(["showing", "hidden"]);
  await popup.locator("#toggle").uncheck();
  await expect(page.locator("lumiglot-overlay")).toHaveCount(0);
  expect(await cueRules()).toBe(false);
  expect(await modes(page)).toEqual(["showing", "disabled"]);
});

test("follows a video added late and then replaced; ignores the small preview", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page } = await open(context, worker, extensionId, "/swap.html", 0);
  await page.waitForFunction(() => document.querySelectorAll("video").length === 2);
  await seek(page, 1, "#first video");
  await expect(overlayBox(page)).toContainText("The first film is on.");
  const first = await rectOf(page, "#first video");
  expect((await box(page)).y).toBeGreaterThan(first.y);

  await page.evaluate(() => (window as unknown as { swapFilm(): void }).swapFilm());
  await page.waitForFunction(() => document.querySelector("#second video") !== null);
  await seek(page, 1, "#second video");
  await expect(overlayBox(page)).toContainText("Now the second film plays.");
  const second = await rectOf(page, "#second video");
  const b = await box(page);
  expect(b.y).toBeGreaterThan(second.y);
  expect(b.y + b.height).toBeLessThanOrEqual(second.y + second.height);
  await expect(page.locator("lumiglot-overlay")).toHaveCount(1);
});

test("Jellyfin-shaped page: its own text is read, hidden while shown, second line in my language", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page, popup } = await open(context, worker, extensionId, "/jellyfin.html");
  await page.evaluate(() => void (document.querySelector("video") as HTMLVideoElement).play());
  await page.waitForTimeout(400);
  await seek(page, 3);
  await expect(overlayBox(page)).toContainText("I think we should");
  await expect(overlayBox(page)).toContainText("talk about it tomorrow.");
  const ownOpacity = () =>
    page.locator(".videoSubtitles").evaluate((el) => getComputedStyle(el).opacity);
  expect(await ownOpacity()).toBe("0");
  const [b, osd] = [await box(page), await rectOf(page, ".osd")];
  expect(b.y + b.height).toBeLessThanOrEqual(osd.y);

  await popup.locator("#mode").selectOption("native");
  await page.bringToFront();
  await expect(page.locator("lumiglot-overlay .line.native")).toHaveText(
    "Creo que deberíamos hablarlo mañana.",
  );

  await page.locator("#fullscreen").click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement !== null)).toBe(true);
  await expect(overlayBox(page)).toBeVisible();
  await page.evaluate(() => document.exitFullscreen());

  await popup.locator("#toggle").uncheck();
  await expect(page.locator("lumiglot-overlay")).toHaveCount(0);
  expect(await ownOpacity()).toBe("1");
});

test("clear messages: drawn subtitles, no subtitles, a frame from another site", async ({
  context,
  worker,
  extensionId,
}) => {
  const drawn = await open(context, worker, extensionId, "/jellyfin.html?drawn");
  await expect(notice(drawn.page)).toContainText("se dibujan como imágenes");
  const none = await context.newPage();
  await none.goto(`${BASE}/generic.html?notracks`);
  await expect(notice(none)).toContainText("No hay subtítulos que Lumiglot pueda leer", {
    timeout: 8_000,
  });
  const framed = await context.newPage();
  await framed.goto(`${BASE}/frame.html`);
  await expect(notice(framed)).toContainText("dentro de un marco de otra web");
});

test("clicks and keys in the box do not reach the player; a word click pauses and resumes", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page } = await open(context, worker, extensionId, "/generic.html");
  await expect(overlayBox(page)).toContainText("tomorrow");
  await page.evaluate(() => void (document.querySelector("video") as HTMLVideoElement).play());
  await page
    .locator("lumiglot-overlay .w", { hasText: /^tomorrow$/ })
    .first()
    .click();
  await expect(page.locator("lumiglot-overlay .panel")).toBeVisible();
  const paused = () =>
    page.evaluate(() => (document.querySelector("video") as HTMLVideoElement).paused);
  await expect.poll(paused).toBe(true);
  await page.keyboard.press("Escape");
  await expect.poll(paused).toBe(false);
  await expect(page.locator("#clicks")).toHaveText("0");
  await expect(page.locator("#keys")).toHaveText("0");
});
