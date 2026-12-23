// Screenshots in Spanish for the PR (SHOTS_DIR=<dir>); skipped in normal runs.
import type { Page } from "@playwright/test";
import { expect, openFilm, overlayBox, test, turnOn, videoBox } from "./fixture";

const dir = process.env.SHOTS_DIR;
test.skip(!dir, "set SHOTS_DIR to take screenshots");

const shot = (page: Page, name: string) => page.screenshot({ path: `${dir}/${name}.png` });
const seek = (page: Page, seconds: number) =>
  page.evaluate((at) => {
    (document.querySelector("video") as HTMLVideoElement).currentTime = at;
  }, seconds);

test("screenshots", async ({ context, worker, extensionId }) => {
  const page = await openFilm(context, "", 25);
  const popup = await turnOn(context, worker, extensionId, page);
  await popup.setViewportSize({ width: 340, height: 430 });
  await popup.locator("#level").selectOption("A2");
  await shot(popup, "01-popup");
  await page.bringToFront();
  await page.mouse.move(0, 0);
  await expect(overlayBox(page)).toContainText("She said");
  await shot(page, "02-modo-original");

  await popup.locator("#mode").selectOption("native");
  await expect(page.locator("lumiglot-overlay .line.native").first()).toBeVisible();
  await shot(page, "03-modo-mi-idioma");

  await popup.locator("#mode").selectOption("hardWords");
  await expect(page.locator("lumiglot-overlay .line.gloss").first()).toBeVisible();
  await shot(page, "04-modo-palabras-dificiles");

  await popup.locator("#mode").selectOption("native");
  await page.bringToFront();
  await page.locator("lumiglot-overlay .w", { hasText: /^reluctant$/ }).click();
  await expect(page.locator("lumiglot-overlay .panel")).toContainText("renuente");
  await shot(page, "05-panel-palabra-ventana");
  await page.locator("lumiglot-overlay .panel button", { hasText: "Guardar palabra" }).click();
  await expect(page.locator("lumiglot-overlay .panel")).toContainText("Guardada");
  await shot(page, "06-palabra-guardada");
  await page.locator("lumiglot-overlay .panel button", { hasText: "Cerrar" }).click();

  await page.locator("#fullscreen").click();
  await expect
    .poll(() => page.evaluate(() => document.fullscreenElement?.id ?? null))
    .toBe("player");
  await page.locator("lumiglot-overlay .w", { hasText: /^punctual$/ }).click();
  await expect(page.locator("lumiglot-overlay .panel")).toContainText("puntual");
  await page.mouse.move(0, 0);
  await shot(page, "07-panel-pantalla-completa");
  await page.keyboard.press("Escape");
  await page.evaluate(() => document.fullscreenElement && document.exitFullscreen());

  // A bright picture, both lines and the word panel.
  const bright = await openFilm(context, "?scene=bright", 25);
  await expect(overlayBox(bright)).toBeVisible();
  await expect.poll(async () => (await videoBox(bright)).width).toBeGreaterThan(0);
  await bright.mouse.move(0, 0);
  await shot(bright, "08-imagen-clara-mi-idioma");
  await bright.locator("lumiglot-overlay .w", { hasText: /^late$/ }).click();
  await shot(bright, "09-imagen-clara-panel");

  // Notices: no second track, and a bare video that went full screen by itself.
  const none = await openFilm(context, "?nonative", 25);
  await expect(overlayBox(none)).toBeVisible();
  await expect(none.locator("lumiglot-overlay .notice")).toBeVisible();
  await none.mouse.move(0, 0);
  await shot(none, "10-aviso-sin-subtitulos-en-tu-idioma");
  await page.bringToFront();
  await page.locator("#fullscreen-video").click();
  await expect
    .poll(() => page.evaluate(() => document.fullscreenElement?.tagName ?? null))
    .toBe("VIDEO");
  await page.evaluate(() => document.exitFullscreen());
  await popup.reload();
  await expect(popup.locator("#bare")).toBeVisible();
  await shot(popup, "11-popup-aviso-pantalla-completa");

  const options = await context.newPage();
  await options.setViewportSize({ width: 700, height: 560 });
  await options.goto(`chrome-extension://${extensionId}/options.html`);
  await expect(options.locator("#saved-count")).toHaveText("Palabras guardadas: 1");
  await shot(options, "12-opciones");
  await options.locator("#delete").click();
  await shot(options, "13-opciones-confirmar-borrado");
});
