// Screenshots in Spanish of the generic adapter for the PR (SHOTS_DIR=<dir>); skipped in normal runs.
import type { Page } from "@playwright/test";
import { expect, overlayBox, test, turnOn } from "./fixture";

const dir = process.env.SHOTS_DIR;
test.skip(!dir, "set SHOTS_DIR to take screenshots");
const shot = (page: Page, name: string) => page.screenshot({ path: `${dir}/${name}.png` });
const seek = (page: Page, at: number) =>
  page.evaluate((s) => {
    const v = document.querySelector("video") as HTMLVideoElement;
    v.pause();
    v.currentTime = s;
  }, at);

test("generic video screenshots", async ({ context, worker, extensionId }) => {
  const page = await context.newPage();
  await page.goto("http://127.0.0.1:4180/generic.html");
  await seek(page, 25);
  const popup = await turnOn(context, worker, extensionId, page);
  await popup.locator("#mode").selectOption("native");
  await page.bringToFront();
  await page.mouse.move(0, 0);
  await expect(page.locator("lumiglot-overlay .line.native").last()).toHaveText(
    "pero nunca es puntual.",
  );
  await shot(page, "01-web-normal-dos-idiomas");
  await popup.locator("#level").selectOption("A1");
  await popup.locator("#mode").selectOption("hardWords");
  await page.bringToFront();
  await expect(page.locator("lumiglot-overlay .line.gloss")).toBeVisible();
  await page.mouse.move(0, 0);
  await shot(page, "02-palabras-dificiles");
  await page
    .locator("lumiglot-overlay .w", { hasText: /^punctual$/ })
    .first()
    .click();
  await expect(page.locator("lumiglot-overlay .panel")).toBeVisible();
  await shot(page, "03-panel-de-palabra");
  await page.keyboard.press("Escape");

  const jelly = await context.newPage();
  await jelly.goto("http://127.0.0.1:4180/jellyfin.html");
  await seek(jelly, 3);
  await popup.bringToFront();
  await popup.locator("#mode").selectOption("native");
  await jelly.bringToFront();
  await jelly.mouse.move(0, 0);
  await expect(jelly.locator("lumiglot-overlay .line.native")).toBeVisible();
  await shot(jelly, "04-pagina-tipo-jellyfin");
  await jelly.locator("#fullscreen").click();
  await expect.poll(() => jelly.evaluate(() => document.fullscreenElement !== null)).toBe(true);
  await jelly.waitForTimeout(500);
  await jelly.mouse.move(0, 0);
  await expect(overlayBox(jelly)).toBeVisible();
  await shot(jelly, "05-pantalla-completa");
  await jelly.evaluate(() => document.exitFullscreen());

  const drawn = await context.newPage();
  await drawn.goto("http://127.0.0.1:4180/jellyfin.html?drawn");
  await expect(drawn.locator("lumiglot-overlay .notice")).toBeVisible();
  await drawn.mouse.move(0, 0);
  await shot(drawn, "06-subtitulos-ilegibles");
});
