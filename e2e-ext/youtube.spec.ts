// The YouTube adapter against OUR page shaped like YouTube's watch page (apps/extension/test-page/youtube.html):
// our own video and invented captions, no contact with youtube.com.
import type { BrowserContext, Page, Worker } from "@playwright/test";
import { box, expect, overlayBox, test, turnOn, videoBox } from "./fixture";

const BASE = "http://127.0.0.1:4180";
const FILM_A = "/watch?v=aaaaaaaaaaa";
const ownCaptionsOpacity = (page: Page) =>
  page.locator(".ytp-caption-window-container").evaluate((el) => getComputedStyle(el).opacity);

async function openYoutube(context: BrowserContext, path = FILM_A, seconds = 2, captions = true) {
  const page = await context.newPage();
  await page.goto(`${BASE}${path}`);
  await page.evaluate(async (at) => {
    const video = document.querySelector("video") as HTMLVideoElement;
    video.pause();
    video.currentTime = at;
  }, seconds);
  if (captions && (await page.locator(".ytp-subtitles-button").isVisible())) {
    await page.locator(".ytp-subtitles-button").click();
  }
  return page;
}

async function ready(context: BrowserContext, worker: Worker, extensionId: string, path = FILM_A) {
  const page = await openYoutube(context, path);
  const popup = await turnOn(context, worker, extensionId, page);
  await page.bringToFront();
  return { page, popup };
}

const seek = (page: Page, seconds: number) =>
  page.evaluate((at) => {
    const video = document.querySelector("video") as HTMLVideoElement;
    video.pause();
    video.currentTime = at;
  }, seconds);

test("the box shows the caption above YouTube's controls and hides YouTube's own text", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page, popup } = await ready(context, worker, extensionId);
  await expect(overlayBox(page)).toContainText("I think we should talk about it tomorrow.");
  const [b, v] = [await box(page), await videoBox(page)];
  const controls = await page.locator(".ytp-chrome-bottom").boundingBox();
  expect(b.x).toBeGreaterThanOrEqual(v.x);
  expect(b.x + b.width).toBeLessThanOrEqual(v.x + v.width + 1);
  expect(b.y + b.height).toBeLessThanOrEqual((controls?.y ?? 0) - 4);
  expect(await ownCaptionsOpacity(page)).toBe("0");

  await popup.locator("#toggle").uncheck();
  await expect(page.locator("lumiglot-overlay")).toHaveCount(0);
  expect(await ownCaptionsOpacity(page)).toBe("1");
});

test("three modes: original, + my language notice, + hard words", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page, popup } = await ready(context, worker, extensionId);
  await expect(overlayBox(page)).toContainText("I think we should talk");
  await popup.locator("#mode").selectOption("native");
  await expect(page.locator("lumiglot-overlay .notice")).toHaveText(
    "Este vídeo no tiene subtítulos en tu idioma.",
  );
  await expect(overlayBox(page)).toContainText("I think we should talk");
  await popup.locator("#level").selectOption("A1");
  await popup.locator("#mode").selectOption("hardWords");
  await seek(page, 10);
  await expect(page.locator("lumiglot-overlay .line.gloss")).toContainText("punctual = puntual");
  await expect(overlayBox(page)).toContainText("She said that she would be late,");
  await expect(overlayBox(page)).toContainText("but she is never punctual.");
});

test("a word click pauses and resumes, and keys in the box do not reach YouTube's shortcuts", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page } = await ready(context, worker, extensionId);
  await expect(overlayBox(page)).toContainText("I think we should talk");
  await page.evaluate(() => {
    (window as { __pageClicks?: number }).__pageClicks = 0; // the CC click above was the page's own
    void (document.querySelector("video") as HTMLVideoElement).play();
  });
  await page.locator("lumiglot-overlay .w", { hasText: /^talk$/ }).click();
  await expect(page.locator("lumiglot-overlay .panel")).toBeVisible();
  expect(
    await page.evaluate(() => (document.querySelector("video") as HTMLVideoElement).paused),
  ).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.locator("lumiglot-overlay .panel")).toBeHidden();
  await expect
    .poll(() => page.evaluate(() => (document.querySelector("video") as HTMLVideoElement).paused))
    .toBe(false);
  // Keys typed in the box are not YouTube's shortcuts (k = play/pause, f = full screen, space...).
  await overlayBox(page).focus();
  const keysBefore = await page.locator("#keys").textContent();
  for (const key of ["k", "Space", "f", "m"]) await page.keyboard.press(key);
  expect(await page.locator("#keys").textContent()).toBe(keysBefore);
  expect(
    await page.evaluate(() => (document.querySelector("video") as HTMLVideoElement).paused),
  ).toBe(false);
  expect(await page.evaluate(() => (window as { __pageClicks?: number }).__pageClicks ?? 0)).toBe(
    0,
  );
});

test("captions off, no captions and live say what to do instead of an empty box", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page } = await ready(context, worker, extensionId);
  await expect(overlayBox(page)).toContainText("I think we should talk");
  await page.locator(".ytp-subtitles-button").click(); // off
  const notice = page.locator("lumiglot-overlay .notice");
  await expect(notice).toHaveText(
    "Activa los subtítulos (botón CC) en el reproductor de YouTube para verlos aquí.",
  );
  await expect(overlayBox(page)).toBeVisible();
  expect(await ownCaptionsOpacity(page)).toBe("0");
  await page.locator("#go-nocc").click();
  await expect(notice).toHaveText("Este vídeo no tiene subtítulos que mostrar aquí.");
  await page.locator("#go-live").click();
  await expect(notice).toHaveText("Las emisiones en directo aún no están soportadas.");
  expect(await ownCaptionsOpacity(page)).toBe("1"); // on a live stream YouTube's own captions stay
});

test("single-page moves: another film, home (miniplayer), Shorts, back, then a video from home", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page } = await ready(context, worker, extensionId);
  await expect(overlayBox(page)).toContainText("I think we should talk");
  await page.locator("#go-b").click();
  await page.waitForURL(/bbbbbbbbbbb/);
  await seek(page, 3);
  await expect(overlayBox(page)).toContainText("second film");
  await expect(overlayBox(page)).not.toContainText("I think we should talk");

  await page.locator("#go-home").click();
  await page.waitForURL(/\/feed/);
  await expect(overlayBox(page)).toBeHidden();
  await expect.poll(() => ownCaptionsOpacity(page)).toBe("1");
  await page.locator("#go-shorts").click();
  await page.waitForURL(/shorts/);
  await expect(overlayBox(page)).toBeHidden();
  await page.goBack();
  await page.goBack();
  await seek(page, 3);
  await expect(overlayBox(page)).toContainText("second film");
  expect(await page.locator("lumiglot-overlay").count()).toBe(1);

  await page.goto(`${BASE}/feed`); // a full load on a page that is not a video
  await expect(page.locator("lumiglot-overlay")).toHaveCount(1);
  await expect(overlayBox(page)).toBeHidden();
  await page.locator("#go-a").click();
  await page.waitForURL(/aaaaaaaaaaa/);
  await page.locator(".ytp-subtitles-button").click();
  await seek(page, 2);
  await expect(overlayBox(page)).toContainText("I think we should talk");
});

test("an advertisement shows no film captions and ends cleanly", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page } = await ready(context, worker, extensionId);
  await expect(overlayBox(page)).toContainText("I think we should talk");
  await page.locator("#ad-toggle").click();
  await expect(overlayBox(page)).toBeHidden();
  await page.locator("#ad-toggle").click();
  await expect(overlayBox(page)).toContainText("I think we should talk");
});

test("theatre mode and full screen keep the box on the picture, clear of the controls", async ({
  context,
  worker,
  extensionId,
}) => {
  const { page } = await ready(context, worker, extensionId);
  await expect(overlayBox(page)).toContainText("I think we should talk");
  const before = await box(page);
  await page.locator("#theater").click();
  await expect.poll(async () => (await box(page)).width).toBeGreaterThan(before.width);
  const [b, v] = [await box(page), await videoBox(page)];
  expect(b.x + b.width).toBeLessThanOrEqual(v.x + v.width + 1);
  expect(v.y + v.height - (b.y + b.height)).toBeGreaterThanOrEqual(54);

  await page.locator(".ytp-fullscreen-button").click();
  await expect
    .poll(() => page.evaluate(() => document.fullscreenElement?.id ?? null))
    .toBe("movie_player");
  await expect(overlayBox(page)).toContainText("I think we should talk");
  const [fb, fv] = [await box(page), await videoBox(page)];
  expect(fb.x).toBeGreaterThanOrEqual(fv.x);
  expect(fb.y + fb.height).toBeLessThanOrEqual(fv.y + fv.height - 54);
  await page.locator("lumiglot-overlay .w", { hasText: /^talk$/ }).click();
  await expect(page.locator("lumiglot-overlay .panel")).toBeVisible();
  await page.keyboard.press("Escape");
  await page.evaluate(() => document.fullscreenElement && document.exitFullscreen());
});

test("auto-generated rolling captions show one growing line, never a repeated one", async ({
  context,
  worker,
  extensionId,
}) => {
  const page = await openYoutube(context, "/watch?v=rrrrrrrrrrr", 0);
  await turnOn(context, worker, extensionId, page);
  await page.bringToFront();
  await page.evaluate(() => void (document.querySelector("video") as HTMLVideoElement).play());
  const seen: string[][] = [];
  for (let i = 0; i < 40; i++) {
    seen.push(await page.locator("lumiglot-overlay .line.original").allTextContents());
    await page.waitForTimeout(150);
  }
  expect(seen.every((rows) => rows.length <= 1)).toBe(true);
  expect(seen.flat().length).toBeGreaterThan(5);
  const finished = new Set(seen.flat());
  expect([...finished].some((line) => line.includes("cats"))).toBe(true);
});
