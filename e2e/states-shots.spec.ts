import { mkdirSync } from "node:fs";
import type { Page } from "@playwright/test";
import { newSteer, pickMatrix, srt, toWatch } from "./auto-subtitles";
import { expect, test } from "./fixtures";
import { openPlayer } from "./helpers";
import { openSheet, toWords } from "./nav";
import { seedSavedLines } from "./shadow-helpers";

// Screenshots for a human look at the empty, loading, error and offline states of the redesign.
// Only when SHOTS_DIR is set.
const dir = process.env.SHOTS_DIR;
test.skip(!dir, "set SHOTS_DIR to take the screenshots");
test.use({ viewport: { width: 360, height: 700 } });

const shot = async (page: Page, name: string) => {
  mkdirSync(dir ?? ".", { recursive: true });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dir}/estado-${name}.png`, fullPage: true });
};
const file = (body: string, name = "x.srt") => ({
  name,
  mimeType: "text/plain",
  buffer: Buffer.from(body),
});

test("offline and own file", async ({ page, context }) => {
  await page.goto("/");
  await context.setOffline(true);
  await shot(page, "01-sin-conexion-ver");
  await page.getByRole("button", { name: /^Search by title/ }).click();
  await shot(page, "02-sin-conexion-buscar");
  await page.getByRole("button", { name: "Other ways to choose a film" }).click();
  await page.getByRole("button", { name: /^I have a subtitle file/ }).click();
  await shot(page, "03-archivo");
  await page.locator('input[type="file"]').first().setInputFiles(file("nothing here"));
  await expect(page.getByRole("alert")).toBeVisible();
  await shot(page, "04-archivo-malo");
  await page
    .locator('input[type="file"]')
    .first()
    .setInputFiles(file(srt(10, "Hello")));
  await shot(page, "05-archivo-listo");
});

test("searching: loading, none, network error, bad key", async ({ page }) => {
  await toWatch(page, newSteer({ results: {}, searchDelayMs: { en: 2500 } }));
  await shot(page, "10-buscar");
  await pickMatrix(page);
  await shot(page, "11-subtitulos-buscando");
  await page.waitForTimeout(3000);
  await shot(page, "12-subtitulos-ninguno");
  await page.getByRole("button", { name: "Watch", exact: true }).click();
  await page.getByRole("button", { name: /^Search by title/ }).click();
  const url = "https://api.themoviedb.org/3/search/multi**";
  const search = page.getByRole("button", { name: "Search", exact: true });
  for (const [name, status] of [
    ["13-red-caida", 0],
    ["14-clave-mala", 401],
    ["15-servicio-caido", 503],
  ] as const) {
    await page.unroute(url);
    await page.route(url, (r) =>
      status === 0 ? r.abort() : r.fulfill({ status, body: "{}", contentType: "application/json" }),
    );
    await page.getByLabel("Film or series title").fill(name);
    await search.click();
    await page.waitForTimeout(1500);
    await shot(page, name);
  }
});

test("a quota error and the ready step", async ({ page }) => {
  await toWatch(page, newSteer({ downloadStatus: 406 }));
  await pickMatrix(page);
  await page.waitForTimeout(1500);
  await shot(page, "16-cuota");
});

test("words with data, and the player with a word open", async ({ page }) => {
  await page.goto("/");
  await toWords(page, "Saved");
  await seedSavedLines(page, "Add words from a file", "Choose a words file");
  await shot(page, "20-anadir-palabras");
  await page.getByRole("button", { name: "Add these words" }).click();
  await shot(page, "21-guardadas");
  await toWords(page, "Review");
  await shot(page, "22-repaso");
  await page.getByRole("button", { name: "Show answer" }).click();
  await shot(page, "23-repaso-respuesta");
  for (let i = 0; i < 2; i++) {
    await page.getByRole("button", { name: "Good", exact: true }).click();
    if (i === 0) await page.getByRole("button", { name: "Show answer" }).click();
  }
  await shot(page, "24-repaso-hecho");
  await toWords(page, "Progress");
  await shot(page, "25-progreso");
});

test("player: word panel, no microphone, history", async ({ page }) => {
  await openPlayer(page);
  await shot(page, "30-antes-de-la-primera-linea");
  await openSheet(page, "Sync");
  await shot(page, "31-sincronizar");
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = () =>
      Promise.reject(new DOMException("no", "NotAllowedError"));
  });
  await page.getByRole("button", { name: "I hear this line now" }).click();
  await page.getByRole("button", { name: "Neo", exact: true }).click();
  await shot(page, "32-palabra");
  await openSheet(page, "Sync");
  await page.getByRole("button", { name: /Let the phone listen/ }).click();
  await shot(page, "33-aviso-microfono");
  await page.getByRole("button", { name: "Understood, start" }).click();
  await page.waitForTimeout(800);
  await shot(page, "34-microfono-denegado");
  await page.getByRole("button", { name: "Watch", exact: true }).click();
  await shot(page, "35-ver-con-historial");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await shot(page, "36-ajustes");
  await page
    .getByRole("button", { name: /Linked devices|Connect|Manage/ })
    .first()
    .click();
  await shot(page, "37-dispositivos");
});
