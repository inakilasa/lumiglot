// Screenshots in Spanish for the PR (SHOTS_DIR=<dir>); skipped in normal runs.
import { box, expect, openFilm, overlayBox, test, turnOn, videoBox } from "./fixture";

const dir = process.env.SHOTS_DIR;
test.skip(!dir, "set SHOTS_DIR to take screenshots");

test("screenshots", async ({ context, worker, extensionId }) => {
  const shot = (page: import("@playwright/test").Page, name: string) =>
    page.screenshot({ path: `${dir}/${name}.png` });

  const page = await openFilm(context);
  const popup = await turnOn(context, worker, extensionId, page);
  await popup.setViewportSize({ width: 340, height: 330 });
  await shot(popup, "08-popup-activado");
  await page.bringToFront();
  await expect(overlayBox(page)).toBeVisible();
  await shot(page, "01-ventana");

  await page.mouse.move(0, 0);
  await page.evaluate(() => {
    const v = document.querySelector("video") as HTMLVideoElement;
    v.currentTime = 25;
  });
  await expect(overlayBox(page)).toContainText("She said");
  await shot(page, "02-dos-lineas");

  const b = await box(page);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await shot(page, "03-con-asas-al-pasar-el-raton");
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 - 200, b.y + b.height / 2 - 170, { steps: 6 });
  await page.mouse.up();
  await page.mouse.move(0, 0);
  await shot(page, "04-movido");
  await overlayBox(page).hover();
  await page.locator("lumiglot-overlay button").click();

  await page.locator("#fullscreen").click();
  await expect
    .poll(() => page.evaluate(() => document.fullscreenElement?.id ?? null))
    .toBe("player");
  await page.mouse.move(0, 0);
  await page.waitForTimeout(400);
  await shot(page, "05-pantalla-completa");
  await page.evaluate(() => document.exitFullscreen());

  for (const scene of ["bright", "dark"]) {
    const other = await openFilm(context, `?scene=${scene}`);
    await expect(overlayBox(other)).toBeVisible();
    await expect.poll(async () => (await videoBox(other)).width).toBeGreaterThan(0);
    await shot(other, scene === "bright" ? "06-imagen-clara" : "07-imagen-oscura");
  }

  await popup.bringToFront();
  await popup.locator("#adjust").click();
  await page.bringToFront();
  await page.evaluate(() => {
    const v = document.querySelector("video") as HTMLVideoElement;
    v.currentTime = 45;
  });
  await page.waitForTimeout(300);
  await shot(page, "09-ajustar-sin-subtitulo");
  await popup.bringToFront();
  await shot(popup, "10-popup-ajustando");
});
