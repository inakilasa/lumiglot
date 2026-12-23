// Screenshots in Spanish for the PR (SHOTS_DIR=<dir>); skipped in normal runs.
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

test("youtube screenshots", async ({ context, worker, extensionId }) => {
  const page = await context.newPage();
  await page.goto("http://127.0.0.1:4180/watch?v=aaaaaaaaaaa");
  await seek(page, 10);
  await page.locator(".ytp-subtitles-button").click();
  const popup = await turnOn(context, worker, extensionId, page);
  await page.bringToFront();
  await page.mouse.move(0, 0);
  await expect(overlayBox(page)).toContainText("She said that she would be late");
  await shot(page, "01-modo-original");
  await popup.locator("#mode").selectOption("native");
  await expect(page.locator("lumiglot-overlay .notice")).toBeVisible();
  await shot(page, "02-modo-mi-idioma-sin-segunda-pista");
  await popup.locator("#level").selectOption("A1");
  await popup.locator("#mode").selectOption("hardWords");
  await expect(page.locator("lumiglot-overlay .line.gloss")).toBeVisible();
  await page.bringToFront();
  await shot(page, "03-modo-palabras-dificiles");
  await page
    .locator("lumiglot-overlay .w", { hasText: /^punctual$/ })
    .first()
    .click();
  await expect(page.locator("lumiglot-overlay .panel")).toBeVisible();
  await shot(page, "04-panel-de-palabra");
  await page.keyboard.press("Escape");
  await page.locator("#theater").click();
  await page.waitForTimeout(500);
  await page.mouse.move(0, 0);
  await shot(page, "05-modo-cine");
  await page.locator(".ytp-fullscreen-button").click();
  await expect
    .poll(() => page.evaluate(() => document.fullscreenElement?.id ?? null))
    .toBe("movie_player");
  await page.waitForTimeout(500);
  await page.mouse.move(0, 0);
  await shot(page, "06-pantalla-completa");
  await page.evaluate(() => document.fullscreenElement && document.exitFullscreen());
  await page.locator(".ytp-subtitles-button").click();
  await expect(page.locator("lumiglot-overlay .notice")).toContainText("Activa los subtítulos");
  await shot(page, "07-subtitulos-desactivados");
});
